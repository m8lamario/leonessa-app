import "server-only";

import { Prisma } from "@prisma/client";

import { writeAuditLog } from "@/features/auth/server/audit-service";
import { isSandboxUserEmail } from "@/features/sandbox/server/sandbox-scope";
import {
  awardFromSourceInTransaction,
  awardLPInTransaction,
  awardXPInTransaction,
  getRewardConfig,
} from "@/features/rewards/server";
import { recordRewardEventInTransaction } from "@/features/rewards/server/reward-events";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import {
  DAILY_CHALLENGE_KEYS,
  DAILY_CHECKIN_SLUG,
  DAILY_LP_CAP,
  DAILY_PREDICTION_SLUG,
  DAILY_XP_CAP,
  isDailyChallengeSlug,
  sourceKeyForDailySlug,
  truncateToDailyCap,
  type DailyChallengeSlug,
  type DailyChallengeView,
} from "../lib/daily-challenge-domain";
import { romeDayBounds, romeDayKey } from "../lib/rome-day";

type TransactionClient = Prisma.TransactionClient;

export type DailyChallengeAwardResult = {
  applied: boolean;
  slug: DailyChallengeSlug;
  dayKey: string;
  skippedReason?: "disabled" | "sandbox" | "already_claimed" | "zero" | "cap";
  xpAwarded: number;
  lpAwarded: number;
  truncated: boolean;
};

export type { DailyChallengeView };

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function idempotencyKey(userId: string, slug: DailyChallengeSlug, dayKey: string) {
  return `daily:${slug}:${userId}:${dayKey}`;
}

async function sumDailyAwardsInTransaction(
  transaction: TransactionClient,
  userId: string,
  dayKey: string,
) {
  const { start, end } = romeDayBounds(dayKey);
  const aggregate = await transaction.rewardEvent.aggregate({
    where: {
      userId,
      kind: "XP_LP",
      sourceKey: { startsWith: "daily." },
      createdAt: { gte: start, lt: end },
    },
    _sum: { lpDelta: true, xpDelta: true },
  });
  return {
    alreadyLp: aggregate._sum.lpDelta ?? 0,
    alreadyXp: aggregate._sum.xpDelta ?? 0,
  };
}

async function awardTruncatedInTransaction(
  transaction: TransactionClient,
  input: {
    userId: string;
    sourceKey: string;
    sourceType: "DAILY_LOGIN" | "MISSION";
    sourceId: string;
    idempotencyKey: string;
    reason: string;
    lp: number;
    xp: number;
  },
) {
  let pointTransactionId: string | null = null;
  if (input.lp > 0) {
    const awarded = await awardLPInTransaction(transaction, {
      userId: input.userId,
      amount: input.lp,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      reason: input.reason,
      idempotencyKey: input.idempotencyKey,
      emitEvent: false,
      sourceKey: input.sourceKey,
    });
    const row =
      "existing" in awarded && awarded.existing
        ? awarded.existing
        : "pointTransaction" in awarded
          ? awarded.pointTransaction
          : null;
    pointTransactionId = row?.id ?? null;
  }
  if (input.xp > 0) {
    const awarded = await awardXPInTransaction(transaction, {
      userId: input.userId,
      amount: input.xp,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      reason: input.reason,
      idempotencyKey: `${input.idempotencyKey}:xp`,
      emitEvent: false,
      sourceKey: input.sourceKey,
    });
    if (!pointTransactionId) {
      const row =
        "existing" in awarded && awarded.existing
          ? awarded.existing
          : "pointTransaction" in awarded
            ? awarded.pointTransaction
            : null;
      pointTransactionId = row?.id ?? null;
    }
  }
  if (input.lp > 0 || input.xp > 0) {
    await recordRewardEventInTransaction(transaction, {
      userId: input.userId,
      kind: "XP_LP",
      xpDelta: input.xp,
      lpDelta: input.lp,
      title: input.reason,
      sourceKey: input.sourceKey,
      idempotencyKey: `${input.idempotencyKey}:event`,
    });
  }
  return pointTransactionId;
}

export async function awardDailyChallengeInTransaction(
  transaction: TransactionClient,
  input: {
    userId: string;
    slug: DailyChallengeSlug;
    now?: Date;
  },
): Promise<DailyChallengeAwardResult> {
  const now = input.now ?? new Date();
  const dayKey = romeDayKey(now);
  const sourceKey = sourceKeyForDailySlug(input.slug);
  const empty = (
    skippedReason: NonNullable<DailyChallengeAwardResult["skippedReason"]>,
    extra?: { truncated?: boolean },
  ): DailyChallengeAwardResult => ({
    applied: false,
    slug: input.slug,
    dayKey,
    skippedReason,
    xpAwarded: 0,
    lpAwarded: 0,
    truncated: extra?.truncated ?? false,
  });

  const user = await transaction.user.findUnique({
    where: { id: input.userId },
    select: { id: true, email: true },
  });
  if (!user || isSandboxUserEmail(user.email)) {
    return empty("sandbox");
  }

  const config = await getRewardConfig(sourceKey);
  if (!config.enabled) {
    return empty("disabled");
  }
  if (config.rewardLp <= 0 && config.rewardXp <= 0) {
    return empty("zero");
  }

  const existingClaim = await transaction.dailyChallengeClaim.findUnique({
    where: {
      userId_slug_dayKey: { userId: input.userId, slug: input.slug, dayKey },
    },
    select: { id: true },
  });
  if (existingClaim) {
    return empty("already_claimed");
  }

  let claim;
  try {
    claim = await transaction.dailyChallengeClaim.create({
      data: {
        userId: input.userId,
        slug: input.slug,
        dayKey,
      },
      select: { id: true },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return empty("already_claimed");
    }
    throw error;
  }

  const spent = await sumDailyAwardsInTransaction(transaction, input.userId, dayKey);
  const capped = truncateToDailyCap({
    alreadyLp: spent.alreadyLp,
    alreadyXp: spent.alreadyXp,
    wantLp: config.rewardLp,
    wantXp: config.rewardXp,
  });

  if (capped.truncated) {
    await writeAuditLog(
      {
        actorId: input.userId,
        action: "CREATE",
        entityType: "DailyChallengeClaim",
        entityId: claim.id,
        metadata: {
          reason: "daily-cap",
          slug: input.slug,
          dayKey,
          wantLp: config.rewardLp,
          wantXp: config.rewardXp,
          awardedLp: capped.lp,
          awardedXp: capped.xp,
          capLp: DAILY_LP_CAP,
          capXp: DAILY_XP_CAP,
        },
      },
      transaction,
    );
  }

  if (capped.lp <= 0 && capped.xp <= 0) {
    return empty("cap", { truncated: true });
  }

  const key = idempotencyKey(input.userId, input.slug, dayKey);
  const sourceType = sourceKey === DAILY_CHALLENGE_KEYS.checkin ? "DAILY_LOGIN" : "MISSION";
  let pointTransactionId: string | null = null;
  let xpAwarded = capped.xp;
  let lpAwarded = capped.lp;

  if (!capped.truncated) {
    const awarded = await awardFromSourceInTransaction(transaction, {
      userId: input.userId,
      sourceKey,
      sourceType,
      sourceId: claim.id,
      idempotencyKey: key,
      reason: config.title,
      now,
    });
    if (!awarded.applied) {
      return {
        applied: false,
        slug: input.slug,
        dayKey,
        skippedReason: awarded.skippedReason === "disabled" ? "disabled" : "zero",
        xpAwarded: 0,
        lpAwarded: 0,
        truncated: false,
      };
    }
    xpAwarded = awarded.xpAwarded;
    lpAwarded = awarded.lpAwarded;
    const lpRow = await transaction.pointTransaction.findUnique({
      where: { idempotencyKey: key },
      select: { id: true },
    });
    const xpRow = lpRow
      ? null
      : await transaction.pointTransaction.findUnique({
          where: { idempotencyKey: `${key}:xp` },
          select: { id: true },
        });
    pointTransactionId = lpRow?.id ?? xpRow?.id ?? null;
  } else {
    pointTransactionId = await awardTruncatedInTransaction(transaction, {
      userId: input.userId,
      sourceKey,
      sourceType,
      sourceId: claim.id,
      idempotencyKey: key,
      reason: config.title,
      lp: capped.lp,
      xp: capped.xp,
    });
  }

  if (pointTransactionId) {
    await transaction.dailyChallengeClaim.update({
      where: { id: claim.id },
      data: { pointTransactionId },
    });
  }

  return {
    applied: true,
    slug: input.slug,
    dayKey,
    xpAwarded,
    lpAwarded,
    truncated: capped.truncated,
  };
}

export async function claimDailyCheckIn(input: { userId: string; now?: Date }) {
  return prisma.$transaction(
    async (transaction) =>
      awardDailyChallengeInTransaction(transaction, {
        userId: input.userId,
        slug: DAILY_CHECKIN_SLUG,
        now: input.now,
      }),
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export async function listEnabledDailyChallenges(userId: string, now = new Date()) {
  const [checkin, prediction] = await Promise.all([
    getRewardConfig(DAILY_CHALLENGE_KEYS.checkin),
    getRewardConfig(DAILY_CHALLENGE_KEYS.prediction),
  ]);
  const configs = [
    { slug: DAILY_CHECKIN_SLUG, config: checkin },
    { slug: DAILY_PREDICTION_SLUG, config: prediction },
  ] as const;
  const enabled = configs.filter((item) => item.config.enabled);
  if (enabled.length === 0) {
    return [] as DailyChallengeView[];
  }

  const dayKey = romeDayKey(now);
  const claims = await prisma.dailyChallengeClaim.findMany({
    where: {
      userId,
      dayKey,
      slug: { in: enabled.map((item) => item.slug) },
    },
    select: { slug: true },
  });
  const claimed = new Set(claims.map((row) => row.slug));

  return enabled.map(({ slug, config }) => ({
    slug,
    sourceKey: sourceKeyForDailySlug(slug),
    title: config.title,
    description: config.description ?? "",
    rewardLp: config.rewardLp,
    rewardXp: config.rewardXp,
    enabled: true,
    claimed: claimed.has(slug),
  }));
}

export function parseDailyChallengeSlug(value: unknown): DailyChallengeSlug {
  if (!isDailyChallengeSlug(value)) {
    throw new AppError("BAD_REQUEST", "Sfida giornaliera non valida.", 400);
  }
  return value;
}
