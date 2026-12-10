import { Prisma, type PointSourceType, type PointType } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getLevelProgress, type LevelProgress } from "@/features/rewards/levels";
import { syncXpOvertakesInTransaction } from "@/features/profile/server/lp-overtake-service";
import { AppError } from "@/utils/errors";

import { getRewardConfig } from "./economy-config-service";
import { getActiveLevelThresholds } from "./economy-levels";
import { recordRewardEventInTransaction } from "./reward-events";

type TransactionClient = Prisma.TransactionClient;

export type AwardPointsInput = {
  userId: string;
  amount: number;
  type: PointType;
  sourceType: PointSourceType;
  sourceId?: string;
  competitionId?: string;
  schoolId?: string;
  reason: string;
  idempotencyKey: string;
  emitEvent?: boolean;
  eventTitle?: string;
  sourceKey?: string;
};

export type AwardPointsResult = {
  applied: boolean;
  transaction: {
    id: string;
    amount: number;
    type: PointType;
    sourceType: PointSourceType;
    sourceId: string | null;
    idempotencyKey: string | null;
    createdAt: Date;
  };
  lpBalance: number | null;
  xp: number | null;
  sspBalance: number | null;
  level: LevelProgress | null;
};

export type UserLPProfile = {
  balance: number;
  xp: number;
  level: LevelProgress;
};

function validateAwardInput(input: AwardPointsInput) {
  if (!input.userId.trim()) {
    throw new TypeError("È necessario specificare un utente.");
  }

  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new RangeError("La quantità di punti deve essere un intero maggiore di zero.");
  }

  if (!input.reason.trim()) {
    throw new TypeError("È necessario specificare il motivo dell'assegnazione.");
  }

  if (!input.idempotencyKey.trim()) {
    throw new TypeError("È necessaria una chiave di idempotenza.");
  }

  if (input.type === "SSP" && !input.schoolId) {
    throw new TypeError("Gli SSP richiedono una scuola di destinazione.");
  }

  if (input.type !== "SSP" && input.schoolId) {
    throw new TypeError("La scuola è ammessa solo per assegnazioni SSP.");
  }

  if (input.type === "SP") {
    throw new TypeError("Il Reward Engine LP MVP non gestisce i punti staff.");
  }
}

async function getExistingAward(transaction: TransactionClient, idempotencyKey: string) {
  return transaction.pointTransaction.findUnique({
    where: { idempotencyKey },
    select: {
      id: true,
      userId: true,
      schoolId: true,
      amount: true,
      type: true,
      sourceType: true,
      sourceId: true,
      competitionId: true,
      reason: true,
      idempotencyKey: true,
      createdAt: true,
    },
  });
}

function assertSameAward(
  existing: {
    userId: string;
    schoolId: string | null;
    competitionId: string | null;
    amount: number;
    type: PointType;
    sourceType: PointSourceType;
    sourceId: string | null;
    reason: string;
  },
  input: AwardPointsInput,
) {
  if (
    existing.userId !== input.userId ||
    existing.schoolId !== (input.schoolId ?? null) ||
    existing.competitionId !== (input.competitionId ?? null) ||
    existing.amount !== input.amount ||
    existing.type !== input.type ||
    existing.sourceType !== input.sourceType ||
    existing.sourceId !== (input.sourceId ?? null) ||
    existing.reason !== input.reason
  ) {
    throw new AppError(
      "CONFLICT",
      "La chiave di idempotenza è già associata a un'assegnazione diversa.",
      409,
    );
  }
}

async function createLPBalance(transaction: TransactionClient, userId: string) {
  return transaction.userLPBalance.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

async function createXPBalance(transaction: TransactionClient, userId: string) {
  return transaction.userXPBalance.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

async function createSSPBalance(transaction: TransactionClient, schoolId: string) {
  return transaction.schoolSupportBalance.upsert({
    where: { schoolId },
    create: { schoolId },
    update: {},
  });
}

export async function getXpInTransaction(transaction: TransactionClient, userId: string) {
  const row = await transaction.userXPBalance.findUnique({
    where: { userId },
    select: { xp: true },
  });
  if (row) return row.xp;
  const lp = await transaction.userLPBalance.findUnique({
    where: { userId },
    select: { lifetimeEarned: true },
  });
  return lp?.lifetimeEarned ?? 0;
}

async function snapshotLevel(xp: number) {
  const thresholds = await getActiveLevelThresholds();
  return getLevelProgress(xp, thresholds);
}

async function maybeEmitAwardEvent(
  transaction: TransactionClient,
  input: AwardPointsInput,
  applied: boolean,
  deltas: { xpDelta: number; lpDelta: number; previousXp: number; nextXp: number },
) {
  if (input.emitEvent === false || !applied) return;
  if (deltas.xpDelta === 0 && deltas.lpDelta === 0) return;

  const previousLevel = (await snapshotLevel(deltas.previousXp)).level;
  const nextLevel = (await snapshotLevel(deltas.nextXp)).level;
  const title = input.eventTitle?.trim() || input.reason;

  await recordRewardEventInTransaction(transaction, {
    userId: input.userId,
    kind: "XP_LP",
    xpDelta: deltas.xpDelta,
    lpDelta: deltas.lpDelta,
    levelFrom: previousLevel,
    levelTo: nextLevel,
    title,
    sourceKey: input.sourceKey ?? null,
    idempotencyKey: `${input.idempotencyKey}:event`,
  });

  if (nextLevel > previousLevel) {
    await recordRewardEventInTransaction(transaction, {
      userId: input.userId,
      kind: "LEVEL_UP",
      xpDelta: 0,
      lpDelta: 0,
      levelFrom: previousLevel,
      levelTo: nextLevel,
      title: `Livello ${previousLevel} → ${nextLevel}`,
      sourceKey: input.sourceKey ?? null,
      idempotencyKey: `${input.idempotencyKey}:level`,
    });
  }
}

async function awardPointsInTransaction(transaction: TransactionClient, input: AwardPointsInput) {
  const existing = await getExistingAward(transaction, input.idempotencyKey);

  if (existing) {
    assertSameAward(existing, input);
    return { existing, applied: false as const };
  }

  const pointTransaction = await transaction.pointTransaction.create({
    data: {
      userId: input.userId,
      schoolId: input.schoolId,
      competitionId: input.competitionId,
      amount: input.amount,
      type: input.type,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      reason: input.reason,
      idempotencyKey: input.idempotencyKey,
    },
    select: {
      id: true,
      userId: true,
      schoolId: true,
      amount: true,
      type: true,
      sourceType: true,
      sourceId: true,
      idempotencyKey: true,
      createdAt: true,
    },
  });

  if (input.type === "XP") {
    const previousXp = await getXpInTransaction(transaction, input.userId);
    const balance = await createXPBalance(transaction, input.userId);
    const updatedBalance = await transaction.userXPBalance.update({
      where: { id: balance.id },
      data: { xp: { increment: input.amount } },
    });
    await syncXpOvertakesInTransaction(transaction, {
      changedUserId: input.userId,
      previousBalance: previousXp,
      nextBalance: updatedBalance.xp,
    });
    await maybeEmitAwardEvent(transaction, input, true, {
      xpDelta: input.amount,
      lpDelta: 0,
      previousXp,
      nextXp: updatedBalance.xp,
    });

    return {
      pointTransaction,
      lpBalance: null as number | null,
      xp: updatedBalance.xp,
      sspBalance: null as number | null,
      applied: true as const,
    };
  }

  if (input.type === "LP") {
    const previousXp = await getXpInTransaction(transaction, input.userId);
    const balance = await createLPBalance(transaction, input.userId);
    const updatedBalance = await transaction.userLPBalance.update({
      where: { id: balance.id },
      data: {
        balance: { increment: input.amount },
        lifetimeEarned: { increment: input.amount },
      },
    });
    await maybeEmitAwardEvent(transaction, input, true, {
      xpDelta: 0,
      lpDelta: input.amount,
      previousXp,
      nextXp: previousXp,
    });

    return {
      pointTransaction,
      lpBalance: updatedBalance.balance,
      xp: previousXp,
      sspBalance: null as number | null,
      applied: true as const,
    };
  }

  if (!input.schoolId) {
    throw new TypeError("Gli SSP richiedono una scuola di destinazione.");
  }

  const balance = await createSSPBalance(transaction, input.schoolId);
  const updatedBalance = await transaction.schoolSupportBalance.update({
    where: { id: balance.id },
    data: {
      points: { increment: input.amount },
      lifetimeEarned: { increment: input.amount },
    },
  });

  return {
    pointTransaction,
    lpBalance: null as number | null,
    xp: null as number | null,
    sspBalance: updatedBalance.points,
    applied: true as const,
  };
}

export async function awardLPInTransaction(
  transaction: TransactionClient,
  input: Omit<AwardPointsInput, "type" | "schoolId">,
) {
  const award = { ...input, type: "LP" as const };
  validateAwardInput(award);
  return awardPointsInTransaction(transaction, award);
}

export async function awardXPInTransaction(
  transaction: TransactionClient,
  input: Omit<AwardPointsInput, "type" | "schoolId">,
) {
  const award = { ...input, type: "XP" as const };
  validateAwardInput(award);
  return awardPointsInTransaction(transaction, award);
}

async function toAwardResult(result: {
  applied: boolean;
  pointTransaction: {
    id: string;
    amount: number;
    type: PointType;
    sourceType: PointSourceType;
    sourceId: string | null;
    idempotencyKey: string | null;
    createdAt: Date;
  };
  lpBalance: number | null;
  xp: number | null;
  sspBalance: number | null;
}): Promise<AwardPointsResult> {
  const xp = result.xp;
  return {
    applied: result.applied,
    transaction: result.pointTransaction,
    lpBalance: result.lpBalance,
    xp,
    sspBalance: result.sspBalance,
    level: xp === null ? null : await snapshotLevel(xp),
  };
}

export async function awardPoints(input: AwardPointsInput): Promise<AwardPointsResult> {
  validateAwardInput(input);

  try {
    const result = await prisma.$transaction(
      async (transaction) => {
        const awarded = await awardPointsInTransaction(transaction, input);

        if (!("existing" in awarded) || !awarded.existing) {
          return toAwardResult({
            applied: true,
            pointTransaction: awarded.pointTransaction,
            lpBalance: awarded.lpBalance,
            xp: awarded.xp,
            sspBalance: awarded.sspBalance,
          });
        }

        const existingLPBalance =
          awarded.existing.type === "LP"
            ? await transaction.userLPBalance.findUnique({
                where: { userId: awarded.existing.userId },
                select: { balance: true },
              })
            : null;
        const existingXP =
          awarded.existing.type === "XP" || awarded.existing.type === "LP"
            ? await getXpInTransaction(transaction, awarded.existing.userId)
            : null;
        const existingSSPBalance =
          awarded.existing.type === "SSP" && awarded.existing.schoolId
            ? await transaction.schoolSupportBalance.findUnique({
                where: { schoolId: awarded.existing.schoolId },
                select: { points: true },
              })
            : null;

        return toAwardResult({
          applied: false,
          pointTransaction: awarded.existing,
          lpBalance: existingLPBalance?.balance ?? null,
          xp: existingXP,
          sspBalance: existingSSPBalance?.points ?? null,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return result;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002" &&
      input.idempotencyKey
    ) {
      const existing = await prisma.pointTransaction.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: {
          id: true,
          userId: true,
          schoolId: true,
          amount: true,
          type: true,
          sourceType: true,
          sourceId: true,
          competitionId: true,
          reason: true,
          idempotencyKey: true,
          createdAt: true,
        },
      });

      if (existing) {
        assertSameAward(existing, input);
        const lpBalance =
          existing.type === "LP"
            ? await prisma.userLPBalance.findUnique({
                where: { userId: existing.userId },
                select: { balance: true },
              })
            : null;
        const xp =
          existing.type === "XP" || existing.type === "LP"
            ? await getXP(existing.userId)
            : null;
        const sspBalance =
          existing.type === "SSP" && existing.schoolId
            ? await prisma.schoolSupportBalance.findUnique({
                where: { schoolId: existing.schoolId },
                select: { points: true },
              })
            : null;

        return toAwardResult({
          applied: false,
          pointTransaction: existing,
          lpBalance: lpBalance?.balance ?? null,
          xp,
          sspBalance: sspBalance?.points ?? null,
        });
      }
    }

    throw error;
  }
}

export function awardLP(
  input: Omit<AwardPointsInput, "type" | "schoolId">,
): Promise<AwardPointsResult> {
  return awardPoints({ ...input, type: "LP" });
}

export function awardXP(
  input: Omit<AwardPointsInput, "type" | "schoolId">,
): Promise<AwardPointsResult> {
  return awardPoints({ ...input, type: "XP" });
}

export function awardSSP(
  input: Omit<AwardPointsInput, "type"> & { schoolId: string },
): Promise<AwardPointsResult> {
  return awardPoints({ ...input, type: "SSP" });
}

export type SpendLPInput = {
  userId: string;
  amount: number;
  sourceType: PointSourceType;
  sourceId?: string;
  reason: string;
  idempotencyKey: string;
  emitEvent?: boolean;
  eventTitle?: string;
  sourceKey?: string;
};

export type SpendLPResult = {
  applied: boolean;
  transaction: {
    id: string;
    amount: number;
    type: PointType;
    sourceType: PointSourceType;
    sourceId: string | null;
    idempotencyKey: string | null;
    createdAt: Date;
  };
  lpBalance: number;
  xp: number;
  level: LevelProgress;
};

function validateSpendInput(input: SpendLPInput) {
  if (!input.userId.trim()) {
    throw new TypeError("È necessario specificare un utente.");
  }

  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new RangeError("La quantità di punti da spendere deve essere un intero maggiore di zero.");
  }

  if (!input.reason.trim()) {
    throw new TypeError("È necessario specificare il motivo della spesa.");
  }

  if (!input.idempotencyKey.trim()) {
    throw new TypeError("È necessaria una chiave di idempotenza.");
  }
}

export async function spendLPInTransaction(
  transaction: TransactionClient,
  input: SpendLPInput,
): Promise<{
  applied: boolean;
  pointTransaction: {
    id: string;
    amount: number;
    type: PointType;
    sourceType: PointSourceType;
    sourceId: string | null;
    idempotencyKey: string | null;
    createdAt: Date;
  };
  lpBalance: number;
  xp: number;
}> {
  validateSpendInput(input);

  const existing = await transaction.pointTransaction.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: {
      id: true,
      userId: true,
      schoolId: true,
      amount: true,
      type: true,
      sourceType: true,
      sourceId: true,
      competitionId: true,
      reason: true,
      idempotencyKey: true,
      createdAt: true,
    },
  });

  const currentXp = await getXpInTransaction(transaction, input.userId);

  if (existing) {
    if (
      existing.userId !== input.userId ||
      existing.amount !== -input.amount ||
      existing.type !== "LP" ||
      existing.sourceType !== input.sourceType ||
      existing.sourceId !== (input.sourceId ?? null) ||
      existing.reason !== input.reason
    ) {
      throw new AppError(
        "CONFLICT",
        "La chiave di idempotenza è già associata a una spesa diversa.",
        409,
      );
    }

    const currentBalanceRecord = await transaction.userLPBalance.findUnique({
      where: { userId: input.userId },
      select: { balance: true },
    });

    return {
      applied: false,
      pointTransaction: existing,
      lpBalance: currentBalanceRecord?.balance ?? 0,
      xp: currentXp,
    };
  }

  const currentBalance = await transaction.userLPBalance.upsert({
    where: { userId: input.userId },
    create: { userId: input.userId, balance: 0, lifetimeEarned: 0 },
    update: {},
  });

  if (currentBalance.balance < input.amount) {
    throw new AppError("BAD_REQUEST", "Saldo LP insufficiente.", 400);
  }

  const pointTransaction = await transaction.pointTransaction.create({
    data: {
      userId: input.userId,
      amount: -input.amount,
      type: "LP",
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      reason: input.reason,
      idempotencyKey: input.idempotencyKey,
    },
    select: {
      id: true,
      userId: true,
      schoolId: true,
      amount: true,
      type: true,
      sourceType: true,
      sourceId: true,
      idempotencyKey: true,
      createdAt: true,
    },
  });

  const updatedBalance = await transaction.userLPBalance.update({
    where: { id: currentBalance.id },
    data: {
      balance: { decrement: input.amount },
    },
    select: { balance: true },
  });

  if (input.emitEvent !== false) {
    await recordRewardEventInTransaction(transaction, {
      userId: input.userId,
      kind: "XP_LP",
      xpDelta: 0,
      lpDelta: -input.amount,
      title: input.eventTitle?.trim() || input.reason,
      sourceKey: input.sourceKey ?? null,
      idempotencyKey: `${input.idempotencyKey}:event`,
    });
  }

  return {
    applied: true,
    pointTransaction,
    lpBalance: updatedBalance.balance,
    xp: currentXp,
  };
}

export async function spendLP(input: SpendLPInput): Promise<SpendLPResult> {
  validateSpendInput(input);

  const result = await prisma.$transaction(
    async (tx) => {
      const spent = await spendLPInTransaction(tx, input);
      return {
        applied: spent.applied,
        transaction: spent.pointTransaction,
        lpBalance: spent.lpBalance,
        xp: spent.xp,
        level: await snapshotLevel(spent.xp),
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  return result;
}

export async function getLPBalance(userId: string): Promise<number> {
  if (!userId.trim()) {
    throw new TypeError("È necessario specificare un utente.");
  }
  const balance = await prisma.userLPBalance.findUnique({
    where: { userId },
    select: { balance: true },
  });
  return balance?.balance ?? 0;
}

export async function getXP(userId: string): Promise<number> {
  if (!userId.trim()) {
    throw new TypeError("È necessario specificare un utente.");
  }
  const xpRow = await prisma.userXPBalance.findUnique({
    where: { userId },
    select: { xp: true },
  });
  if (xpRow) return xpRow.xp;
  const lp = await prisma.userLPBalance.findUnique({
    where: { userId },
    select: { lifetimeEarned: true },
  });
  return lp?.lifetimeEarned ?? 0;
}

export async function getUserLPProfile(userId: string): Promise<UserLPProfile> {
  if (!userId.trim()) {
    throw new TypeError("È necessario specificare un utente.");
  }

  const [lpRow, xp] = await Promise.all([
    prisma.userLPBalance.findUnique({
      where: { userId },
      select: { balance: true },
    }),
    getXP(userId),
  ]);

  return {
    balance: lpRow?.balance ?? 0,
    xp,
    level: await snapshotLevel(xp),
  };
}

export async function getSchoolSupportPoints(schoolId: string): Promise<number> {
  if (!schoolId.trim()) {
    throw new TypeError("È necessario specificare una scuola.");
  }

  const balance = await prisma.schoolSupportBalance.findUnique({
    where: { schoolId },
    select: { points: true },
  });

  return balance?.points ?? 0;
}

export function sourceTypeForKey(key: string, explicit?: PointSourceType): PointSourceType {
  if (explicit) return explicit;
  if (key.startsWith("referral.")) return "REFERRAL";
  if (key.startsWith("prediction.")) return "MATCH_PREDICTION";
  if (key.startsWith("badge")) return "BADGE";
  if (key.startsWith("events.")) return "EVENT";
  if (key.startsWith("streak.")) return "STREAK";
  if (key === "dailyLogin") return "DAILY_LOGIN";
  if (key === "daily.checkin") return "DAILY_LOGIN";
  if (key.startsWith("weekly.")) return "WEEKLY_FAN";
  if (key.startsWith("daily.")) return "MISSION";
  if (key === "email.verification" || key.startsWith("mission.")) return "MISSION";
  if (key.startsWith("fanta.")) return "MISSION";
  if (key.startsWith("achievement.")) return "ACHIEVEMENT";
  return "MANUAL";
}

export type AwardFromSourceInput = {
  userId: string;
  sourceKey: string;
  sourceId?: string;
  idempotencyKey: string;
  reason?: string;
  sourceType?: PointSourceType;
  now?: Date;
};

export type AwardFromSourceResult = {
  applied: boolean;
  skippedReason?: "disabled" | "zero" | "window" | "limit" | "cooldown";
  xpAwarded: number;
  lpAwarded: number;
  lpBalance: number;
  xp: number;
  level: LevelProgress;
};

async function assertSourceWindow(config: {
  enabled: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
  rewardXp: number;
  rewardLp: number;
}, now: Date): Promise<"disabled" | "zero" | "window" | null> {
  if (!config.enabled) return "disabled";
  if (config.rewardXp <= 0 && config.rewardLp <= 0) return "zero";
  if (config.startsAt && now < config.startsAt) return "window";
  if (config.endsAt && now > config.endsAt) return "window";
  return null;
}

export async function awardFromSourceInTransaction(
  transaction: TransactionClient,
  input: AwardFromSourceInput,
): Promise<AwardFromSourceResult> {
  const now = input.now ?? new Date();
  const config = await getRewardConfig(input.sourceKey);
  const skip = await assertSourceWindow(config, now);
  const snapshotXp = await getXpInTransaction(transaction, input.userId);
  const lpRow = await transaction.userLPBalance.findUnique({
    where: { userId: input.userId },
    select: { balance: true },
  });
  const empty = async (reason: NonNullable<AwardFromSourceResult["skippedReason"]>) => ({
    applied: false,
    skippedReason: reason,
    xpAwarded: 0,
    lpAwarded: 0,
    lpBalance: lpRow?.balance ?? 0,
    xp: snapshotXp,
    level: await snapshotLevel(snapshotXp),
  });

  if (skip) return empty(skip);

  if (config.maxPerUser && config.maxPerUser > 0) {
    const used = await transaction.rewardEvent.count({
      where: { userId: input.userId, sourceKey: input.sourceKey, kind: "XP_LP" },
    });
    if (used >= config.maxPerUser) return empty("limit");
  }

  if (config.cooldownSeconds && config.cooldownSeconds > 0) {
    const last = await transaction.rewardEvent.findFirst({
      where: { userId: input.userId, sourceKey: input.sourceKey, kind: "XP_LP" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (last && now.getTime() - last.createdAt.getTime() < config.cooldownSeconds * 1000) {
      return empty("cooldown");
    }
  }

  const sourceType = sourceTypeForKey(input.sourceKey, input.sourceType);
  const reason = input.reason?.trim() || config.title;
  let xpAwarded = 0;
  let lpAwarded = 0;
  let nextXp = snapshotXp;
  let lpBalance = lpRow?.balance ?? 0;
  let anyApplied = false;

  if (config.rewardXp > 0) {
    const awarded = await awardXPInTransaction(transaction, {
      userId: input.userId,
      amount: config.rewardXp,
      sourceType,
      sourceId: input.sourceId,
      reason,
      idempotencyKey: `${input.idempotencyKey}:xp`,
      emitEvent: false,
      sourceKey: input.sourceKey,
    });
    if (!("existing" in awarded) || !awarded.existing) {
      anyApplied = awarded.applied || anyApplied;
      xpAwarded = config.rewardXp;
      nextXp = awarded.xp ?? nextXp + config.rewardXp;
    } else {
      nextXp = awarded.xp ?? nextXp;
    }
  }

  if (config.rewardLp > 0) {
    const awarded = await awardLPInTransaction(transaction, {
      userId: input.userId,
      amount: config.rewardLp,
      sourceType,
      sourceId: input.sourceId,
      reason,
      idempotencyKey: input.idempotencyKey,
      emitEvent: false,
      sourceKey: input.sourceKey,
    });
    if (!("existing" in awarded) || !awarded.existing) {
      anyApplied = awarded.applied || anyApplied;
      lpAwarded = config.rewardLp;
      lpBalance = awarded.lpBalance ?? lpBalance;
    } else {
      lpBalance = awarded.lpBalance ?? lpBalance;
      anyApplied = anyApplied;
    }
  }

  if (anyApplied && (xpAwarded > 0 || lpAwarded > 0)) {
    const previousLevel = (await snapshotLevel(snapshotXp)).level;
    const nextLevel = (await snapshotLevel(nextXp)).level;
    await recordRewardEventInTransaction(transaction, {
      userId: input.userId,
      kind: "XP_LP",
      xpDelta: xpAwarded,
      lpDelta: lpAwarded,
      levelFrom: previousLevel,
      levelTo: nextLevel,
      title: reason,
      sourceKey: input.sourceKey,
      idempotencyKey: `${input.idempotencyKey}:event`,
    });
    if (nextLevel > previousLevel) {
      await recordRewardEventInTransaction(transaction, {
        userId: input.userId,
        kind: "LEVEL_UP",
        levelFrom: previousLevel,
        levelTo: nextLevel,
        title: `Livello ${previousLevel} → ${nextLevel}`,
        sourceKey: input.sourceKey,
        idempotencyKey: `${input.idempotencyKey}:level`,
      });
    }
  }

  return {
    applied: anyApplied,
    xpAwarded,
    lpAwarded,
    lpBalance,
    xp: nextXp,
    level: await snapshotLevel(nextXp),
  };
}

export async function awardFromSource(input: AwardFromSourceInput): Promise<AwardFromSourceResult> {
  return prisma.$transaction(
    async (tx) => awardFromSourceInTransaction(tx, input),
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
