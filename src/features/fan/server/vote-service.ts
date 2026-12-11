import "server-only";

import { Prisma } from "@prisma/client";

import { writeAuditLog } from "@/features/auth/server/audit-service";
import { romeWeekBounds, romeWeekKey } from "@/features/challenges/lib/rome-day";
import { awardFromSourceInTransaction, awardLPInTransaction, getRewardConfig } from "@/features/rewards/server";
import { recordRewardEventInTransaction } from "@/features/rewards/server/reward-events";
import { isSandboxUserEmail } from "@/features/sandbox/server/sandbox-scope";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import {
  FAN_AUDIT_ENTITIES,
  FAN_VOTE_RATE_LIMIT,
  FAN_VOTE_RATE_WINDOW_MS,
  truncateToWeeklyCap,
  WEEKLY_LP_CAP,
  WEEKLY_VOTE_KEY,
  weeklyVoteIdempotencyKey,
} from "../lib/weekly-economy";

type VoteUser = {
  id: string;
  email: string;
  emailVerified: Date | null;
};

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export function assertVoterEligible(user: VoteUser) {
  if (!user.emailVerified) {
    throw new AppError("FORBIDDEN", "Verifica l'email per votare.", 403);
  }
}

async function assertFanRateLimit(transaction: Prisma.TransactionClient, userId: string, now: Date) {
  const windowStart = new Date(now.getTime() - FAN_VOTE_RATE_WINDOW_MS);
  const count = await transaction.auditLog.count({
    where: {
      actorId: userId,
      action: "CREATE",
      entityType: { in: [...FAN_AUDIT_ENTITIES] },
      createdAt: { gte: windowStart },
    },
  });
  if (count >= FAN_VOTE_RATE_LIMIT) {
    throw new AppError("RATE_LIMITED", "Troppe azioni, riprova tra un minuto.", 429);
  }
}

async function assertNotSelfVote(
  transaction: Prisma.TransactionClient,
  userId: string,
  playerId: string,
) {
  const member = await transaction.teamMember.findUnique({
    where: { id: playerId },
    select: { userId: true },
  });
  if (member?.userId === userId) {
    throw new AppError("FORBIDDEN", "Non puoi votare te stesso.", 403);
  }
}

async function sumWeeklyLpInTransaction(
  transaction: Prisma.TransactionClient,
  userId: string,
  now: Date,
) {
  const weekKey = romeWeekKey(now);
  const { start, end } = romeWeekBounds(weekKey);
  const aggregate = await transaction.rewardEvent.aggregate({
    where: {
      userId,
      kind: "XP_LP",
      sourceKey: { startsWith: "weekly." },
      createdAt: { gte: start, lt: end },
    },
    _sum: { lpDelta: true },
  });
  return aggregate._sum.lpDelta ?? 0;
}

async function awardWeeklyVote(
  transaction: Prisma.TransactionClient,
  input: { userId: string; email: string; weekKey: string; entityId: string; now: Date },
) {
  if (isSandboxUserEmail(input.email)) return;
  const config = await getRewardConfig(WEEKLY_VOTE_KEY);
  if (!config.enabled || config.rewardLp <= 0) return;
  const alreadyLp = await sumWeeklyLpInTransaction(transaction, input.userId, input.now);
  const capped = truncateToWeeklyCap({ alreadyLp, wantLp: config.rewardLp });
  if (capped.truncated) {
    await writeAuditLog(
      {
        actorId: input.userId,
        action: "CREATE",
        entityType: "FanWeekVote",
        entityId: input.entityId,
        metadata: {
          reason: "weekly-cap",
          weekKey: input.weekKey,
          wantLp: config.rewardLp,
          awardedLp: capped.lp,
          capLp: WEEKLY_LP_CAP,
        },
      },
      transaction,
    );
  }
  if (capped.lp <= 0) return;

  const idempotencyKey = weeklyVoteIdempotencyKey(input.userId, input.weekKey);
  if (capped.lp === config.rewardLp) {
    await awardFromSourceInTransaction(transaction, {
      userId: input.userId,
      sourceKey: WEEKLY_VOTE_KEY,
      sourceId: input.entityId,
      idempotencyKey,
      reason: "Voto giocatore della settimana",
      now: input.now,
    });
    return;
  }

  await awardLPInTransaction(transaction, {
    userId: input.userId,
    amount: capped.lp,
    sourceType: "WEEKLY_FAN",
    sourceId: input.entityId,
    reason: "Voto giocatore della settimana (tetto)",
    idempotencyKey,
    emitEvent: false,
    sourceKey: WEEKLY_VOTE_KEY,
  });
  await recordRewardEventInTransaction(transaction, {
    userId: input.userId,
    kind: "XP_LP",
    sourceKey: WEEKLY_VOTE_KEY,
    lpDelta: capped.lp,
    xpDelta: 0,
    title: "Voto giocatore della settimana (tetto)",
    idempotencyKey: `${idempotencyKey}:event`,
  });
}

export async function voteWeeklyPlayer(input: {
  user: VoteUser;
  playerId: string;
  now?: Date;
}) {
  assertVoterEligible(input.user);
  const now = input.now ?? new Date();
  try {
    return await prisma.$transaction(async (transaction) => {
      await assertFanRateLimit(transaction, input.user.id, now);
      await assertNotSelfVote(transaction, input.user.id, input.playerId);
      const week = await transaction.fanWeek.findFirst({
        where: { status: "OPEN", opensAt: { lte: now }, closesAt: { gt: now } },
        select: { id: true, weekKey: true, closesAt: true },
      });
      if (!week) {
        throw new AppError("CONFLICT", "Le urne della settimana sono chiuse.", 409);
      }
      const candidate = await transaction.fanWeekCandidate.findUnique({
        where: { fanWeekId_playerId: { fanWeekId: week.id, playerId: input.playerId } },
        select: { id: true },
      });
      if (!candidate) {
        throw new AppError("BAD_REQUEST", "Giocatore non in shortlist.", 400);
      }
      let vote;
      try {
        vote = await transaction.fanWeekVote.create({
          data: {
            fanWeekId: week.id,
            userId: input.user.id,
            playerId: input.playerId,
          },
          select: { id: true },
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new AppError("CONFLICT", "Hai già votato questa settimana.", 409);
        }
        throw error;
      }
      await writeAuditLog(
        {
          actorId: input.user.id,
          action: "CREATE",
          entityType: "FanWeekVote",
          entityId: vote.id,
          metadata: { weekKey: week.weekKey, playerId: input.playerId },
        },
        transaction,
      );
      await awardWeeklyVote(transaction, {
        userId: input.user.id,
        email: input.user.email,
        weekKey: week.weekKey,
        entityId: vote.id,
        now,
      });
      return { voteId: vote.id, weekKey: week.weekKey };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  }
}

export async function voteMatchMvp(input: { user: VoteUser; playerId: string; matchId: string; now?: Date }) {
  assertVoterEligible(input.user);
  const now = input.now ?? new Date();
  return prisma.$transaction(async (transaction) => {
    await assertFanRateLimit(transaction, input.user.id, now);
    await assertNotSelfVote(transaction, input.user.id, input.playerId);
    const poll = await transaction.matchMvpPoll.findUnique({
      where: { matchId: input.matchId },
      select: { id: true, status: true, closesAt: true },
    });
    if (!poll || poll.status !== "OPEN" || poll.closesAt <= now) {
      throw new AppError("CONFLICT", "Il voto MVP è chiuso.", 409);
    }
    const candidate = await transaction.matchMvpCandidate.findUnique({
      where: { pollId_playerId: { pollId: poll.id, playerId: input.playerId } },
      select: { id: true },
    });
    if (!candidate) {
      throw new AppError("BAD_REQUEST", "Giocatore non candidato MVP.", 400);
    }
    let vote;
    try {
      vote = await transaction.matchMvpVote.create({
        data: { pollId: poll.id, userId: input.user.id, playerId: input.playerId },
        select: { id: true },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError("CONFLICT", "Hai già votato l'MVP di questa partita.", 409);
      }
      throw error;
    }
    await writeAuditLog(
      {
        actorId: input.user.id,
        action: "CREATE",
        entityType: "MatchMvpVote",
        entityId: vote.id,
        metadata: { matchId: input.matchId, playerId: input.playerId },
      },
      transaction,
    );
    return { voteId: vote.id };
  });
}

export async function voteGoalClip(input: { user: VoteUser; clipId: string; now?: Date }) {
  assertVoterEligible(input.user);
  const now = input.now ?? new Date();
  try {
    return await prisma.$transaction(async (transaction) => {
      await assertFanRateLimit(transaction, input.user.id, now);
      const clip = await transaction.goalClip.findUnique({
        where: { id: input.clipId },
        select: { id: true, weekKey: true, status: true },
      });
      if (!clip || clip.status !== "APPROVED") {
        throw new AppError("BAD_REQUEST", "Clip non votabile.", 400);
      }
      const round = await transaction.goalClipRound.findUnique({
        where: { weekKey: clip.weekKey },
        select: { status: true, opensAt: true, closesAt: true },
      });
      if (
        !round ||
        round.status !== "OPEN" ||
        now < round.opensAt ||
        now >= round.closesAt
      ) {
        throw new AppError("CONFLICT", "Le urne dei gol sono chiuse.", 409);
      }
      let vote;
      try {
        vote = await transaction.goalClipVote.create({
          data: {
            clipId: clip.id,
            userId: input.user.id,
            weekKey: clip.weekKey,
          },
          select: { id: true },
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new AppError("CONFLICT", "Hai già votato il gol di questa settimana.", 409);
        }
        throw error;
      }
      await writeAuditLog(
        {
          actorId: input.user.id,
          action: "CREATE",
          entityType: "GoalClipVote",
          entityId: vote.id,
          metadata: { weekKey: clip.weekKey },
        },
        transaction,
      );
      return { voteId: vote.id, weekKey: clip.weekKey };
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  }
}

export async function voteMatchSupport(input: {
  user: VoteUser;
  matchId: string;
  choice: "HOME" | "AWAY";
  now?: Date;
}) {
  assertVoterEligible(input.user);
  const now = input.now ?? new Date();
  return prisma.$transaction(async (transaction) => {
    await assertFanRateLimit(transaction, input.user.id, now);
    const match = await transaction.match.findFirst({
      where: { id: input.matchId, deletedAt: null },
      select: { id: true, startAt: true, status: true },
    });
    if (!match) {
      throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
    }
    if (match.startAt <= now || match.status !== "SCHEDULED") {
      throw new AppError("CONFLICT", "Il sostegno è chiuso dopo il calcio d'inizio.", 409);
    }
    let vote;
    try {
      vote = await transaction.matchSupportVote.create({
        data: { userId: input.user.id, matchId: match.id, choice: input.choice },
        select: { id: true },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError("CONFLICT", "Hai già scelto chi sostenere.", 409);
      }
      throw error;
    }
    await writeAuditLog(
      {
        actorId: input.user.id,
        action: "CREATE",
        entityType: "MatchSupportVote",
        entityId: vote.id,
        metadata: { matchId: match.id, choice: input.choice },
      },
      transaction,
    );
    return { voteId: vote.id, choice: input.choice };
  });
}
