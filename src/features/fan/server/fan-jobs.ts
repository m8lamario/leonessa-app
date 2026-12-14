import "server-only";

import { staffSettledMatchWhere } from "@/features/matches/lib/staff-grace";

import { Prisma } from "@prisma/client";

import { nextRomeMonday, previousRomeWeekKey, romeWeekBounds } from "@/features/challenges/lib/rome-day";
import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { MVP_MATCH_NOTIFICATION_TYPE, WEEKLY_PLAYER_NOTIFICATION_TYPE } from "@/features/notifications/constants";
import { enqueueFanNotifications } from "@/features/notifications/server/notification-service";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

import { MVP_WINDOW_MS, mvpPollDecision, pickMvpWinner } from "../lib/mvp";
import { weekRoundStatus } from "../lib/shortlist";
import { mvpNotifyCopy, weeklyPlayerNotifyCopy } from "../lib/week-copy";
import { awardFanBadgeIfUser, MVP_MATCH_BADGE_SLUG, WEEKLY_PLAYER_BADGE_SLUG } from "./badge-service";
import {
  countFinishedMatchesInWeek,
  countStaffMatchesInsideGraceInWeek,
  eventCandidateSource,
  toCandidateCreateData,
  toMvpCandidateCreateData,
} from "./candidate-source";

export const FAN_WEEKLY_LEASE_NAME = "fan-weekly";
export { closeDueGoalClipRounds } from "./goal-clip-service";
const CUP_SLUG = slugForLeonessaCupEdition("runtime");

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function tryAcquireFanWeeklyLease(now: Date, holder = FAN_WEEKLY_LEASE_NAME) {
  const nextMonday = nextRomeMonday(now);
  const rows = await prisma.$queryRaw<Array<{ name: string }>>`
    INSERT INTO "CronLease" ("name", "lockedUntil", "holder", "updatedAt")
    VALUES (${FAN_WEEKLY_LEASE_NAME}, ${nextMonday}, ${holder}, now())
    ON CONFLICT ("name") DO UPDATE
    SET
      "lockedUntil" = ${nextMonday},
      "holder" = ${holder},
      "updatedAt" = now()
    WHERE "CronLease"."lockedUntil" <= ${now}
    RETURNING "name"
  `;
  return Boolean(rows[0]?.name);
}

async function notifyWeeklyWinner(input: {
  weekKey: string;
  initials: string;
  jerseyNumber: number | null;
  schoolShortName: string;
  now: Date;
}) {
  const votes = await prisma.fanWeekVote.findMany({
    where: { fanWeek: { weekKey: input.weekKey } },
    select: { userId: true },
  });
  const userIds = [...new Set(votes.map((vote) => vote.userId))];
  if (userIds.length === 0) return;
  const copy = weeklyPlayerNotifyCopy(input);
  await enqueueFanNotifications({
    kind: WEEKLY_PLAYER_NOTIFICATION_TYPE,
    inboxType: "GAMIFICATION",
    userIds,
    title: copy.title,
    body: copy.body,
    shortBody: copy.title,
    linkUrl: "/altro/settimana",
    dedupeKeyForUser: (userId) => `weekly-player:${input.weekKey}:${userId}`,
    idempotencyKeyForDevice: (userId, deviceId) => `weekly-player:${input.weekKey}:${userId}:${deviceId}`,
    now: input.now,
  });
}

async function notifyMvpWinner(input: {
  matchId: string;
  pollId: string;
  initials: string;
  jerseyNumber: number | null;
  schoolShortName: string;
  now: Date;
}) {
  const votes = await prisma.matchMvpVote.findMany({
    where: { pollId: input.pollId },
    select: { userId: true },
  });
  const userIds = [...new Set(votes.map((vote) => vote.userId))];
  if (userIds.length === 0) return;
  const copy = mvpNotifyCopy(input);
  await enqueueFanNotifications({
    kind: MVP_MATCH_NOTIFICATION_TYPE,
    inboxType: "GAMIFICATION",
    userIds,
    title: copy.title,
    body: copy.body,
    shortBody: copy.title,
    linkUrl: `/live/${input.matchId}`,
    matchId: input.matchId,
    dedupeKeyForUser: (userId) => `mvp-match:${input.pollId}:${userId}`,
    idempotencyKeyForDevice: (userId, deviceId) => `mvp-match:${input.pollId}:${userId}:${deviceId}`,
    now: input.now,
  });
}

/**
 * Writes Match.finishedAt once when status is FINISHED.
 * Granularity is the fan-tick (~2 minutes), not the ESL sync.
 */
export async function stampFinishedMatches(now = new Date()) {
  const result = await prisma.match.updateMany({
    where: {
      deletedAt: null,
      status: "FINISHED",
      finishedAt: null,
    },
    data: { finishedAt: now },
  });
  return { stamped: result.count };
}

export async function closeDueMvpPolls(now = new Date()) {
  const expiredAwaiting = await prisma.matchMvpPoll.updateMany({
    where: { status: "AWAITING_ADMIN", closesAt: { lte: now } },
    data: { status: "SKIPPED", closedAt: now },
  });

  const due = await prisma.matchMvpPoll.findMany({
    where: { status: "OPEN", closesAt: { lte: now } },
    select: {
      id: true,
      matchId: true,
      candidates: {
        select: {
          playerId: true,
          eventPoints: true,
          goals: true,
          jerseyNumber: true,
          initials: true,
          schoolShortName: true,
          player: { select: { userId: true } },
        },
      },
      votes: { select: { playerId: true } },
    },
    take: 40,
  });

  let closed = 0;
  for (const poll of due) {
    const voteCounts = new Map<string, number>();
    for (const vote of poll.votes) {
      voteCounts.set(vote.playerId, (voteCounts.get(vote.playerId) ?? 0) + 1);
    }
    const winnerPlayerId = pickMvpWinner(
      poll.candidates.map((candidate) => ({
        playerId: candidate.playerId,
        eventPoints: candidate.eventPoints,
        goals: candidate.goals,
        jerseyNumber: candidate.jerseyNumber,
        votes: voteCounts.get(candidate.playerId) ?? 0,
      })),
    );
    const updated = await prisma.matchMvpPoll.updateMany({
      where: { id: poll.id, status: "OPEN" },
      data: { status: "CLOSED", winnerPlayerId, closedAt: now },
    });
    if (updated.count === 0) continue;
    closed += 1;
    const winner = poll.candidates.find((candidate) => candidate.playerId === winnerPlayerId);
    if (winner) {
      await awardFanBadgeIfUser({ userId: winner.player.userId, slug: MVP_MATCH_BADGE_SLUG });
      await notifyMvpWinner({
        matchId: poll.matchId,
        pollId: poll.id,
        initials: winner.initials,
        jerseyNumber: winner.jerseyNumber,
        schoolShortName: winner.schoolShortName,
        now,
      });
    }
  }
  return { closed, skippedAwaiting: expiredAwaiting.count };
}

export async function openMvpPolls(now = new Date()) {
  const matches = await prisma.match.findMany({
    where: {
      deletedAt: null,
      status: "FINISHED",
      finishedAt: { not: null },
      mvpPoll: { is: null },
      competition: { slug: CUP_SLUG, deletedAt: null },
      // STAFF matches: wait the 5-min reopen window so a reopen does not kill the poll.
      AND: [staffSettledMatchWhere(now)],
    },
    select: {
      id: true,
      finishedAt: true,
    },
    take: 40,
  });

  let opened = 0;
  let skipped = 0;
  let awaiting = 0;
  for (const match of matches) {
    const finishedAt = match.finishedAt;
    if (!finishedAt) continue;
    const candidates = await eventCandidateSource.matchCandidates(match.id);
    const status = mvpPollDecision({ candidateCount: candidates.length, finishedAt, now });
    const closesAt = new Date(finishedAt.getTime() + MVP_WINDOW_MS);

    try {
      await prisma.matchMvpPoll.create({
        data: {
          matchId: match.id,
          status,
          opensAt: now,
          closesAt,
          candidates:
            status === "OPEN" ? { create: candidates.map(toMvpCandidateCreateData) } : undefined,
        },
      });
      if (status === "OPEN") opened += 1;
      else if (status === "AWAITING_ADMIN") awaiting += 1;
      else skipped += 1;
    } catch (error) {
      if (isUniqueViolation(error)) continue;
      throw error;
    }
  }

  return { opened, skipped, awaiting };
}

async function freezeWeek(weekKey: string, now = new Date()) {
  const existing = await prisma.fanWeek.findUnique({ where: { weekKey }, select: { id: true } });
  if (existing) return { created: false as const, weekKey, status: null };

  const { start, end } = romeWeekBounds(weekKey);
  const pendingStaff = await countStaffMatchesInsideGraceInWeek({ start, end }, now);
  if (pendingStaff > 0) {
    logger.info(
      { weekKey, pendingStaff },
      "Fan week freeze deferred: STAFF matches still in the 5-minute grace window",
    );
    return { created: false as const, weekKey, status: null };
  }
  const opensAt = end;
  const closesAt = new Date(end.getTime() + 7 * 24 * 60 * 60 * 1000);
  const auto = await eventCandidateSource.weekCandidates({ start, end }, now);
  const finishedMatchCount = await countFinishedMatchesInWeek({ start, end }, now);
  const status = weekRoundStatus({ qualified: auto.length, finishedMatchCount });
  const candidates = status === "OPEN" ? auto.map(toCandidateCreateData) : [];

  try {
    await prisma.fanWeek.create({
      data: {
        weekKey,
        status,
        opensAt,
        closesAt,
        candidates: candidates.length > 0 ? { create: candidates } : undefined,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { created: false as const, weekKey, status };
    throw error;
  }

  logger.info({ weekKey, status, candidates: candidates.length }, "Fan week frozen");
  return { created: true as const, weekKey, status };
}

async function closeExpiredWeeks(now: Date) {
  const due = await prisma.fanWeek.findMany({
    where: { status: "OPEN", closesAt: { lte: now } },
    select: {
      id: true,
      weekKey: true,
      candidates: {
        select: {
          playerId: true,
          eventPoints: true,
          goals: true,
          jerseyNumber: true,
          initials: true,
          schoolShortName: true,
          player: { select: { userId: true } },
        },
      },
      votes: { select: { playerId: true } },
    },
  });

  let closed = 0;
  for (const week of due) {
    const voteCounts = new Map<string, number>();
    for (const vote of week.votes) {
      voteCounts.set(vote.playerId, (voteCounts.get(vote.playerId) ?? 0) + 1);
    }
    const winnerPlayerId = pickMvpWinner(
      week.candidates.map((candidate) => ({
        playerId: candidate.playerId,
        eventPoints: candidate.eventPoints,
        goals: candidate.goals,
        jerseyNumber: candidate.jerseyNumber,
        votes: voteCounts.get(candidate.playerId) ?? 0,
      })),
    );
    const updated = await prisma.fanWeek.updateMany({
      where: { id: week.id, status: "OPEN" },
      data: { status: "CLOSED", winnerPlayerId, closedAt: now },
    });
    if (updated.count === 0) continue;
    closed += 1;
    const winner = week.candidates.find((candidate) => candidate.playerId === winnerPlayerId);
    if (winner) {
      await awardFanBadgeIfUser({ userId: winner.player.userId, slug: WEEKLY_PLAYER_BADGE_SLUG });
      await notifyWeeklyWinner({
        weekKey: week.weekKey,
        initials: winner.initials,
        jerseyNumber: winner.jerseyNumber,
        schoolShortName: winner.schoolShortName,
        now,
      });
    }
  }
  return { closed };
}

export async function ensureWeeklyFanRound(now = new Date()) {
  const acquired = await tryAcquireFanWeeklyLease(now);
  if (!acquired) {
    return { ran: false as const, closed: 0, created: false as const, weekKey: null };
  }
  try {
    const closed = await closeExpiredWeeks(now);
    const weekKey = previousRomeWeekKey(now);
    const frozen = await freezeWeek(weekKey, now);
    return { ran: true as const, closed: closed.closed, created: frozen.created, weekKey };
  } catch (error) {
    logger.error({ err: error }, "Weekly fan round failed");
    throw error;
  }
}
