import "server-only";

import { Prisma, type PointSourceType } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";
import { FALLBACK_LEVEL_THRESHOLDS } from "@/features/rewards/levels";

import { awardLPInTransaction, awardXPInTransaction, spendLPInTransaction } from "./reward-engine";
import { invalidateEconomyLevelCache } from "./economy-levels";
import { recordRewardEventInTransaction } from "./reward-events";

export async function getEconomyOverview() {
  const [lpAgg, xpAgg, spentAgg, redemptionCount, recentUsers, recentTx] = await Promise.all([
    prisma.userLPBalance.aggregate({ _sum: { balance: true, lifetimeEarned: true } }),
    prisma.userXPBalance.aggregate({ _sum: { xp: true } }),
    prisma.pointTransaction.aggregate({
      where: { type: "LP", amount: { lt: 0 } },
      _sum: { amount: true },
    }),
    prisma.rewardRedemption.count({ where: { status: "COMPLETED" } }),
    prisma.userLPBalance.count({
      where: { updatedAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
    }),
    prisma.pointTransaction.findMany({
      where: { type: { in: ["LP", "XP"] } },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        amount: true,
        type: true,
        sourceType: true,
        reason: true,
        createdAt: true,
        user: { select: { name: true, surname: true, email: true } },
      },
    }),
  ]);

  return {
    lpInCirculation: lpAgg._sum.balance ?? 0,
    lpLifetimeEarned: lpAgg._sum.lifetimeEarned ?? 0,
    xpGenerated: xpAgg._sum.xp ?? 0,
    lpSpent: Math.abs(spentAgg._sum.amount ?? 0),
    rewardsRedeemed: redemptionCount,
    recentActiveUsers: recentUsers,
    recentTransactions: recentTx,
  };
}

export async function getEconomyTransactions(options?: { limit?: number; userId?: string }) {
  const rows = await prisma.pointTransaction.findMany({
    where: {
      type: { in: ["LP", "XP"] },
      userId: options?.userId,
    },
    orderBy: { createdAt: "desc" },
    take: options?.limit ?? 80,
    select: {
      id: true,
      userId: true,
      amount: true,
      type: true,
      sourceType: true,
      sourceId: true,
      reason: true,
      idempotencyKey: true,
      createdAt: true,
      user: { select: { name: true, surname: true, email: true } },
    },
  });

  const grouped = new Map<
    string,
    {
      id: string;
      user: { name: string | null; surname: string | null; email: string };
      sourceType: PointSourceType;
      reason: string;
      reference: string | null;
      xp: number;
      lp: number;
      createdAt: Date;
      status: "applied";
    }
  >();

  for (const row of rows) {
    const key = `${row.userId}:${row.sourceType}:${row.sourceId ?? row.reason}:${Math.floor(row.createdAt.getTime() / 1000)}`;
    const current = grouped.get(key);
    if (!current) {
      grouped.set(key, {
        id: row.id,
        user: row.user,
        sourceType: row.sourceType,
        reason: row.reason,
        reference: row.sourceId,
        xp: row.type === "XP" ? row.amount : 0,
        lp: row.type === "LP" ? row.amount : 0,
        createdAt: row.createdAt,
        status: "applied",
      });
    } else {
      if (row.type === "XP") current.xp += row.amount;
      if (row.type === "LP") current.lp += row.amount;
    }
  }

  return [...grouped.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function getEconomyLevels() {
  const rows = await prisma.economyLevel.findMany({
    orderBy: [{ sortOrder: "asc" }, { level: "asc" }],
    include: { badge: { select: { id: true, name: true } } },
  });
  if (rows.length > 0) return rows;
  return FALLBACK_LEVEL_THRESHOLDS.map((row) => ({
    id: `default-${row.level}`,
    level: row.level,
    xpRequired: row.xpRequired,
    name: row.name,
    badgeId: null,
    active: true,
    sortOrder: row.level,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    badge: null,
  }));
}

export async function upsertEconomyLevel(
  actorId: string | null,
  input: {
    id?: string;
    level: number;
    xpRequired: number;
    name: string;
    badgeId?: string | null;
    active?: boolean;
    sortOrder?: number;
  },
) {
  if (!Number.isInteger(input.level) || input.level < 1) {
    throw new RangeError("Il livello deve essere un intero maggiore di zero.");
  }
  if (!Number.isInteger(input.xpRequired) || input.xpRequired < 0) {
    throw new RangeError("La soglia XP deve essere un intero maggiore o uguale a zero.");
  }
  if (!input.name.trim()) {
    throw new TypeError("Il nome del livello è obbligatorio.");
  }

  const data = {
    level: input.level,
    xpRequired: input.xpRequired,
    name: input.name.trim(),
    badgeId: input.badgeId || null,
    active: input.active ?? true,
    sortOrder: input.sortOrder ?? input.level,
  };

  const row = input.id && !input.id.startsWith("default-")
    ? await prisma.economyLevel.update({ where: { id: input.id }, data })
    : await prisma.economyLevel.upsert({
        where: { level: input.level },
        create: data,
        update: data,
      });

  invalidateEconomyLevelCache();

  if (actorId) {
    await prisma.auditLog.create({
      data: {
        actorId,
        action: "ECONOMY_LEVEL_UPDATE",
        entityType: "EconomyLevel",
        entityId: row.id,
        metadata: data,
      },
    });
  }

  return row;
}

export async function deleteEconomyLevel(actorId: string | null, id: string) {
  if (id.startsWith("default-")) {
    throw new AppError("BAD_REQUEST", "Persisti prima i livelli nel database.", 400);
  }
  const existing = await prisma.economyLevel.findUnique({ where: { id } });
  if (!existing) throw new AppError("NOT_FOUND", "Livello non trovato.", 404);
  if (existing.level === 1 && existing.xpRequired === 0) {
    throw new AppError("BAD_REQUEST", "Il livello 1 non può essere eliminato.", 400);
  }

  await prisma.economyLevel.delete({ where: { id } });
  invalidateEconomyLevelCache();
  if (actorId) {
    await prisma.auditLog.create({
      data: {
        actorId,
        action: "ECONOMY_LEVEL_UPDATE",
        entityType: "EconomyLevel",
        entityId: id,
        metadata: { deleted: true, level: existing.level },
      },
    });
  }
}

export async function getFantaRewardRules() {
  return prisma.economyFantaRewardRule.findMany({
    orderBy: [{ enabled: "desc" }, { placement: "asc" }, { createdAt: "asc" }],
  });
}

export async function upsertFantaRewardRule(
  actorId: string | null,
  input: {
    id?: string;
    key: string;
    title: string;
    description?: string | null;
    scope?: string;
    placement?: number | null;
    topN?: number | null;
    rewardXp?: number;
    rewardLp?: number;
    enabled?: boolean;
  },
) {
  const key = input.key.trim().toLowerCase().replace(/\s+/g, ".");
  if (!key) throw new TypeError("La chiave è obbligatoria.");
  const data = {
    key,
    title: input.title.trim(),
    description: input.description ?? null,
    scope: input.scope?.trim() || "MATCHDAY",
    placement: input.placement ?? null,
    topN: input.topN ?? null,
    rewardXp: input.rewardXp ?? 0,
    rewardLp: input.rewardLp ?? 0,
    enabled: input.enabled ?? false,
  };

  const row = input.id
    ? await prisma.economyFantaRewardRule.update({ where: { id: input.id }, data })
    : await prisma.economyFantaRewardRule.create({ data });

  if (actorId) {
    await prisma.auditLog.create({
      data: {
        actorId,
        action: "CREATE",
        entityType: "EconomyFantaRewardRule",
        entityId: row.id,
        metadata: data,
      },
    });
  }

  return row;
}

export async function deleteFantaRewardRule(actorId: string | null, id: string) {
  await prisma.economyFantaRewardRule.delete({ where: { id } });
  if (actorId) {
    await prisma.auditLog.create({
      data: {
        actorId,
        action: "DELETE",
        entityType: "EconomyFantaRewardRule",
        entityId: id,
      },
    });
  }
}

export async function applyAdminAdjustment(input: {
  actorId: string;
  userId: string;
  xpDelta: number;
  lpDelta: number;
  reason: string;
}) {
  if (!input.userId.trim()) throw new TypeError("Utente obbligatorio.");
  if (!input.reason.trim()) throw new TypeError("Il motivo è obbligatorio.");
  if (!Number.isInteger(input.xpDelta) || !Number.isInteger(input.lpDelta)) {
    throw new RangeError("XP e LP devono essere interi.");
  }
  if (input.xpDelta === 0 && input.lpDelta === 0) {
    throw new RangeError("Specifica almeno un delta XP o LP.");
  }

  const user = await prisma.user.findFirst({
    where: { id: input.userId, deletedAt: null },
    select: { id: true },
  });
  if (!user) throw new AppError("NOT_FOUND", "Utente non trovato.", 404);

  const idempotencyKey = `admin-adjust:${input.actorId}:${input.userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;

  return prisma.$transaction(
    async (tx) => {
      if (input.xpDelta > 0) {
        await awardXPInTransaction(tx, {
          userId: input.userId,
          amount: input.xpDelta,
          sourceType: "ADMIN_ADJUSTMENT",
          reason: input.reason,
          idempotencyKey: `${idempotencyKey}:xp`,
          emitEvent: false,
          sourceKey: "admin.adjustment",
        });
      } else if (input.xpDelta < 0) {
        const current = await tx.userXPBalance.upsert({
          where: { userId: input.userId },
          create: { userId: input.userId, xp: 0 },
          update: {},
        });
        const nextXp = Math.max(0, current.xp + input.xpDelta);
        const applied = nextXp - current.xp;
        if (applied !== 0) {
          await tx.pointTransaction.create({
            data: {
              userId: input.userId,
              amount: applied,
              type: "XP",
              sourceType: "ADMIN_ADJUSTMENT",
              reason: input.reason,
              idempotencyKey: `${idempotencyKey}:xp`,
            },
          });
          await tx.userXPBalance.update({
            where: { id: current.id },
            data: { xp: nextXp },
          });
        }
      }

      if (input.lpDelta > 0) {
        await awardLPInTransaction(tx, {
          userId: input.userId,
          amount: input.lpDelta,
          sourceType: "ADMIN_ADJUSTMENT",
          reason: input.reason,
          idempotencyKey: `${idempotencyKey}:lp`,
          emitEvent: false,
          sourceKey: "admin.adjustment",
        });
      } else if (input.lpDelta < 0) {
        await spendLPInTransaction(tx, {
          userId: input.userId,
          amount: Math.abs(input.lpDelta),
          sourceType: "ADMIN_ADJUSTMENT",
          reason: input.reason,
          idempotencyKey: `${idempotencyKey}:lp`,
          emitEvent: false,
          sourceKey: "admin.adjustment",
        });
      }

      await recordRewardEventInTransaction(tx, {
        userId: input.userId,
        kind: "XP_LP",
        xpDelta: input.xpDelta,
        lpDelta: input.lpDelta,
        title: input.reason,
        sourceKey: "admin.adjustment",
        idempotencyKey: `${idempotencyKey}:event`,
      });

      const adjustment = await tx.economyAdjustment.create({
        data: {
          userId: input.userId,
          actorId: input.actorId,
          xpDelta: input.xpDelta,
          lpDelta: input.lpDelta,
          reason: input.reason,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: input.actorId,
          action: "ECONOMY_ADMIN_ADJUSTMENT",
          entityType: "EconomyAdjustment",
          entityId: adjustment.id,
          metadata: {
            userId: input.userId,
            xpDelta: input.xpDelta,
            lpDelta: input.lpDelta,
            reason: input.reason,
          },
        },
      });

      return adjustment;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export async function searchUsersForAdjustment(query: string) {
  const q = query.trim();
  if (q.length < 2) return [];
  return prisma.user.findMany({
    where: {
      deletedAt: null,
      OR: [
        { email: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { name: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { surname: { contains: q, mode: Prisma.QueryMode.insensitive } },
      ],
    },
    select: { id: true, name: true, surname: true, email: true },
    take: 8,
    orderBy: [{ surname: "asc" }, { name: "asc" }],
  });
}
