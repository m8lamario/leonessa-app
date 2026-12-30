import "server-only";

import { Prisma, type MatchPredictionChoice, type MatchStatus } from "@prisma/client";

import { awardDailyChallengeInTransaction } from "@/features/challenges/server";
import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { staffGraceCutoff } from "@/features/matches/lib/staff-grace";
import { prisma } from "@/lib/prisma";
import {
  awardLPInTransaction,
  awardXPInTransaction,
  getRewardConfig,
  spendLPInTransaction,
} from "@/features/rewards/server";
import { recordRewardEventInTransaction } from "@/features/rewards/server/reward-events";
import { AppError } from "@/utils/errors";

import {
  buildPredictionIdempotencyKey,
  getCommunitySplit,
  getPredictionAccuracy,
  getPredictionRewardKeys,
  getPredictionSubmitIssue,
  getSettlementOutcome,
  isPredictionCutoffPassed,
  PREDICTION_RATE_LIMIT_MESSAGE,
  PREDICTION_RATE_LIMIT_PER_HOUR,
  PREDICTION_SUBMIT_MESSAGES,
  resolvePenaltyAmount,
  type MatchStatusForPrediction,
} from "../lib/prediction-domain";
import type { DashboardPrediction } from "../types";

type TransactionClient = Prisma.TransactionClient;

const LEONESSA_CUP_SLUG = slugForLeonessaCupEdition("runtime");

function toMatchStatus(status: MatchStatus): MatchStatusForPrediction {
  return status;
}

function submitMessage(issue: keyof typeof PREDICTION_SUBMIT_MESSAGES) {
  return PREDICTION_SUBMIT_MESSAGES[issue];
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function throwSubmitIssue(issue: keyof typeof PREDICTION_SUBMIT_MESSAGES): never {
  if (issue === "MATCH_NOT_FOUND") {
    throw new AppError("NOT_FOUND", submitMessage(issue), 404);
  }
  if (issue === "CUTOFF_PASSED") {
    throw new AppError("CUTOFF_PASSED", submitMessage(issue), 409);
  }
  throw new AppError("BAD_REQUEST", submitMessage(issue), 400);
}

export async function getPredictionRewardAmounts() {
  const keys = getPredictionRewardKeys();
  const [correct, incorrect] = await Promise.all([
    getRewardConfig(keys.correct),
    getRewardConfig(keys.incorrect),
  ]);

  return {
    correctLp: correct.enabled ? correct.rewardLp : 0,
    incorrectLp: incorrect.enabled ? incorrect.rewardLp : 0,
    correctXp: correct.enabled ? correct.rewardXp : 0,
    incorrectXp: incorrect.enabled ? incorrect.rewardXp : 0,
    correctEnabled: correct.enabled,
    incorrectEnabled: incorrect.enabled,
  };
}

export async function getCommunityPredictionSplit(matchId: string) {
  const [home, away] = await Promise.all([
    prisma.matchPrediction.count({ where: { matchId, choice: "HOME" } }),
    prisma.matchPrediction.count({ where: { matchId, choice: "AWAY" } }),
  ]);
  return getCommunitySplit({ home, away });
}

export async function getUserPredictionStats(userId: string) {
  const [correct, wrong] = await Promise.all([
    prisma.matchPrediction.count({ where: { userId, status: "SETTLED_CORRECT" } }),
    prisma.matchPrediction.count({ where: { userId, status: "SETTLED_WRONG" } }),
  ]);
  return getPredictionAccuracy({ correct, wrong });
}

export async function submitMatchPrediction(input: {
  userId: string;
  matchId: string;
  choice: unknown;
  now?: Date;
}) {
  const now = input.now ?? new Date();

  return prisma.$transaction(
    async (transaction) => {
      const match = await transaction.match.findFirst({
        where: { id: input.matchId, deletedAt: null },
        select: {
          id: true,
          startAt: true,
          status: true,
        },
      });

      const existing = match
        ? await transaction.matchPrediction.findUnique({
            where: { userId_matchId: { userId: input.userId, matchId: match.id } },
            select: { id: true, status: true },
          })
        : null;

      const issue = getPredictionSubmitIssue({
        now,
        startAt: match?.startAt ?? now,
        matchStatus: match ? toMatchStatus(match.status) : null,
        currentStatus: existing?.status ?? null,
        choice: input.choice,
      });
      if (issue) {
        throwSubmitIssue(issue);
      }

      const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
      const recentUpdates = await transaction.matchPrediction.count({
        where: {
          userId: input.userId,
          updatedAt: { gte: hourAgo },
        },
      });
      if (recentUpdates >= PREDICTION_RATE_LIMIT_PER_HOUR) {
        throw new AppError("RATE_LIMITED", PREDICTION_RATE_LIMIT_MESSAGE, 429);
      }

      const choice = input.choice as MatchPredictionChoice;

      if (existing) {
        const updated = await transaction.matchPrediction.updateMany({
          where: { id: existing.id, status: "OPEN" },
          data: { choice, chosenAt: now },
        });
        if (updated.count === 0) {
          throwSubmitIssue("CUTOFF_PASSED");
        }
      } else {
        try {
          await transaction.matchPrediction.create({
            data: {
              userId: input.userId,
              matchId: input.matchId,
              choice,
              status: "OPEN",
              chosenAt: now,
            },
          });
        } catch (error) {
          if (!isUniqueViolation(error)) throw error;
          const updated = await transaction.matchPrediction.updateMany({
            where: {
              userId: input.userId,
              matchId: input.matchId,
              status: "OPEN",
            },
            data: { choice, chosenAt: now },
          });
          if (updated.count === 0) {
            throwSubmitIssue("CUTOFF_PASSED");
          }
        }
      }

      const prediction = await transaction.matchPrediction.findUnique({
        where: { userId_matchId: { userId: input.userId, matchId: input.matchId } },
        select: {
          id: true,
          matchId: true,
          choice: true,
          status: true,
          chosenAt: true,
        },
      });
      if (!prediction) {
        throw new AppError("INTERNAL_ERROR", "Impossibile salvare il pronostico.", 500);
      }

      const dailyChallenge = await awardDailyChallengeInTransaction(transaction, {
        userId: input.userId,
        slug: "prediction",
        now,
      });

      return { ...prediction, dailyChallenge };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export async function lockPredictionsAtKickoff(now = new Date()) {
  const result = await prisma.matchPrediction.updateMany({
    where: {
      status: "OPEN",
      match: {
        deletedAt: null,
        OR: [{ status: { not: "SCHEDULED" } }, { startAt: { lte: now } }],
      },
    },
    data: {
      status: "LOCKED",
      lockedAt: now,
    },
  });
  return { locked: result.count };
}

async function settleOnePrediction(
  transaction: TransactionClient,
  input: {
    prediction: {
      id: string;
      userId: string;
      choice: MatchPredictionChoice;
      status: string;
    };
    match: {
      id: string;
      status: MatchStatus;
      homeScore: number;
      awayScore: number;
    };
    rewards: Awaited<ReturnType<typeof getPredictionRewardAmounts>>;
  },
) {
  if (
    input.prediction.status === "SETTLED_CORRECT" ||
    input.prediction.status === "SETTLED_WRONG" ||
    input.prediction.status === "VOID"
  ) {
    return { applied: false };
  }

  const outcome = getSettlementOutcome({
    matchStatus: toMatchStatus(input.match.status),
    choice: input.prediction.choice,
    homeScore: input.match.homeScore,
    awayScore: input.match.awayScore,
  });

  if (outcome.status === "VOID") {
    await transaction.matchPrediction.update({
      where: { id: input.prediction.id },
      data: {
        status: "VOID",
        settledAt: new Date(),
        lockedAt: new Date(),
        resultChoice: null,
        rewardAmount: 0,
      },
    });
    return { applied: true };
  }

  let rewardAmount = 0;
  let pointTransactionId: string | null = null;
  let xpAwarded = 0;
  let lpDelta = 0;

  if (outcome.status === "SETTLED_CORRECT" && input.rewards.correctEnabled) {
    if (input.rewards.correctLp > 0) {
      const awarded = await awardLPInTransaction(transaction, {
        userId: input.prediction.userId,
        amount: input.rewards.correctLp,
        sourceType: "MATCH_PREDICTION",
        sourceId: input.prediction.id,
        reason: "Pronostico corretto",
        idempotencyKey: buildPredictionIdempotencyKey(input.prediction.id, "correct"),
        emitEvent: false,
        sourceKey: "prediction.correct",
      });
      const transactionRow =
        "existing" in awarded && awarded.existing
          ? awarded.existing
          : "pointTransaction" in awarded
            ? awarded.pointTransaction
            : null;
      if (!transactionRow) {
        throw new AppError(
          "INTERNAL_ERROR",
          "Impossibile registrare la ricompensa del pronostico.",
          500,
        );
      }
      rewardAmount = transactionRow.amount;
      pointTransactionId = transactionRow.id;
      lpDelta = input.rewards.correctLp;
    }
    if (input.rewards.correctXp > 0) {
      await awardXPInTransaction(transaction, {
        userId: input.prediction.userId,
        amount: input.rewards.correctXp,
        sourceType: "MATCH_PREDICTION",
        sourceId: input.prediction.id,
        reason: "Pronostico corretto",
        idempotencyKey: `${buildPredictionIdempotencyKey(input.prediction.id, "correct")}:xp`,
        emitEvent: false,
        sourceKey: "prediction.correct",
      });
      xpAwarded = input.rewards.correctXp;
    }
  }

  if (
    outcome.status === "SETTLED_WRONG" &&
    input.rewards.incorrectEnabled &&
    input.rewards.incorrectLp > 0
  ) {
    const balance = await transaction.userLPBalance.findUnique({
      where: { userId: input.prediction.userId },
      select: { balance: true },
    });
    const penalty = resolvePenaltyAmount({
      configuredPenalty: input.rewards.incorrectLp,
      currentBalance: balance?.balance ?? 0,
    });

    if (penalty > 0) {
      const spent = await spendLPInTransaction(transaction, {
        userId: input.prediction.userId,
        amount: penalty,
        sourceType: "MATCH_PREDICTION",
        sourceId: input.prediction.id,
        reason: "Pronostico errato",
        idempotencyKey: buildPredictionIdempotencyKey(input.prediction.id, "incorrect"),
        emitEvent: false,
        sourceKey: "prediction.incorrect",
      });
      rewardAmount = spent.pointTransaction.amount;
      pointTransactionId = spent.pointTransaction.id;
      lpDelta = -penalty;
    } else {
      rewardAmount = 0;
    }
  }

  if (xpAwarded !== 0 || lpDelta !== 0) {
    const eventKey =
      outcome.status === "SETTLED_CORRECT"
        ? `${buildPredictionIdempotencyKey(input.prediction.id, "correct")}:event`
        : `${buildPredictionIdempotencyKey(input.prediction.id, "incorrect")}:event`;
    await recordRewardEventInTransaction(transaction, {
      userId: input.prediction.userId,
      kind: "XP_LP",
      xpDelta: xpAwarded,
      lpDelta,
      title: outcome.status === "SETTLED_CORRECT" ? "Pronostico corretto" : "Pronostico errato",
      sourceKey:
        outcome.status === "SETTLED_CORRECT" ? "prediction.correct" : "prediction.incorrect",
      idempotencyKey: eventKey,
    });
  }

  await transaction.matchPrediction.update({
    where: { id: input.prediction.id },
    data: {
      status: outcome.status,
      settledAt: new Date(),
      lockedAt: new Date(),
      resultChoice: outcome.resultChoice,
      rewardAmount,
      pointTransactionId,
    },
  });

  return { applied: true };
}

export async function settlePredictionsForMatch(matchId: string) {
  const match = await prisma.match.findFirst({
    where: { id: matchId, deletedAt: null },
    select: { id: true, status: true, homeScore: true, awayScore: true },
  });

  if (!match || (match.status !== "FINISHED" && match.status !== "CANCELLED")) {
    return { settled: 0 };
  }

  const rewards = await getPredictionRewardAmounts();
  const pending = await prisma.matchPrediction.findMany({
    where: { matchId, status: { in: ["OPEN", "LOCKED"] } },
    select: { id: true, userId: true, choice: true, status: true },
  });

  let settled = 0;

  for (const prediction of pending) {
    const result = await prisma.$transaction(
      async (transaction) => {
        const current = await transaction.matchPrediction.findUnique({
          where: { id: prediction.id },
          select: { id: true, userId: true, choice: true, status: true },
        });
        if (!current) return { applied: false };
        return settleOnePrediction(transaction, { prediction: current, match, rewards });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    if (result.applied) settled += 1;
  }

  return { settled };
}

export async function settleDuePredictions() {
  const matches = await prisma.match.findMany({
    where: {
      deletedAt: null,
      status: { in: ["FINISHED", "CANCELLED"] },
      predictions: { some: { status: { in: ["OPEN", "LOCKED"] } } },
      OR: [
        { status: "CANCELLED" },
        { managedBy: "ESL" },
        { managedBy: "LCS" },
        { managedBy: "STAFF", finishedAt: { lte: staffGraceCutoff() } },
      ],
    },
    select: { id: true },
  });

  let settled = 0;
  for (const match of matches) {
    settled += (await settlePredictionsForMatch(match.id)).settled;
  }
  return { matches: matches.length, settled };
}

export async function getFeaturedPrediction(
  userId: string,
  followingMatchIds: Set<string>,
  now = new Date(),
): Promise<DashboardPrediction | null> {
  const competition = await prisma.competition.findUnique({
    where: { slug: LEONESSA_CUP_SLUG },
    select: { id: true },
  });
  if (!competition) return null;

  const match = await prisma.match.findFirst({
    where: {
      competitionId: competition.id,
      deletedAt: null,
      status: { in: ["SCHEDULED", "LIVE"] },
    },
    select: {
      id: true,
      startAt: true,
      venue: true,
      status: true,
      homeTeam: { select: { name: true } },
      awayTeam: { select: { name: true } },
    },
    orderBy: [{ status: "desc" }, { startAt: "asc" }],
  });

  if (!match) return null;

  const [prediction, split, rewards] = await Promise.all([
    prisma.matchPrediction.findUnique({
      where: { userId_matchId: { userId, matchId: match.id } },
      select: { choice: true, status: true },
    }),
    getCommunityPredictionSplit(match.id),
    getPredictionRewardAmounts(),
  ]);

  const cutoffPassed = isPredictionCutoffPassed({
    now,
    startAt: match.startAt,
    matchStatus: toMatchStatus(match.status),
  });
  const status =
    prediction == null
      ? "NONE"
      : cutoffPassed && prediction.status === "OPEN"
        ? "LOCKED"
        : prediction.status;

  const dateTimeFormatter = new Intl.DateTimeFormat("it-IT", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Europe/Rome",
  });

  return {
    matchId: match.id,
    homeTeam: match.homeTeam.name,
    awayTeam: match.awayTeam.name,
    schedule: dateTimeFormatter.format(match.startAt),
    venue: match.venue ?? "Sede da comunicare",
    startAt: match.startAt.toISOString(),
    matchStatus: match.status,
    following: followingMatchIds.has(match.id),
    editable: !cutoffPassed && (!prediction || prediction.status === "OPEN"),
    choice: prediction?.choice ?? null,
    status,
    correctRewardLp: rewards.correctLp,
    incorrectPenaltyLp: rewards.incorrectLp,
    split,
  };
}
