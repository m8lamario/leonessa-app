import "server-only";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { officialMatchEventsWhere } from "@/features/matches/lib/official-events";
import { staffSettledMatchWhere } from "@/features/matches/lib/staff-grace";
import { MARKET } from "@/features/fanta/constants/fanta";
import { resolveFantasyRoundForMatch } from "@/features/lcs/server/matchday-resolve";
import { prisma } from "@/lib/prisma";

import {
  FANTA_MARKET_NOTIFICATION_TYPE,
  MATCH_GOAL_NOTIFICATION_TYPE,
  MATCH_RESULT_NOTIFICATION_TYPE,
  PREDICTION_DEADLINE_NOTIFICATION_TYPE,
} from "../constants";
import { livePathForMatch } from "../lib/deep-link";
import { PRODUCTION_FAN_USER_WHERE } from "../lib/fan-audience";
import {
  deadlineDedupeKey,
  deadlineIdempotencyKey,
  goalDedupeKey,
  goalEventKey,
  goalIdempotencyKey,
  marketDedupeKey,
  marketIdempotencyKey,
  resultDedupeKey,
  resultIdempotencyKey,
} from "../lib/idempotency";
import { listFanAudienceForMatch } from "./match-audience";
import { enqueueFanNotifications, processPendingDeliveries } from "./notification-service";

const LEONESSA_CUP_SLUG = slugForLeonessaCupEdition("runtime");
const GOAL_LOOKBACK_MS = 30 * 60 * 1000;
const RESULT_LOOKBACK_MS = 3 * 60 * 60 * 1000;
const REMINDER_LEAD_MS = 2 * 60 * 60 * 1000;
const REMINDER_WINDOW_MS = 4 * 60 * 1000;

function inLeadWindow(targetAt: Date, now: Date) {
  const delta = targetAt.getTime() - now.getTime();
  return delta >= 0 && delta <= REMINDER_LEAD_MS + REMINDER_WINDOW_MS && delta >= REMINDER_LEAD_MS - REMINDER_WINDOW_MS;
}

export async function dispatchGoalNotifications(now = new Date()) {
  const from = new Date(now.getTime() - GOAL_LOOKBACK_MS);
  const events = await prisma.matchEvent.findMany({
    where: {
      type: { in: ["GOAL", "OWN_GOAL"] },
      createdAt: { gte: from },
      ...officialMatchEventsWhere(),
      match: {
        deletedAt: null,
        competition: { slug: LEONESSA_CUP_SLUG, deletedAt: null },
        OR: [
          { status: "LIVE" },
          { status: "FINISHED", updatedAt: { gte: from } },
        ],
      },
    },
    select: {
      id: true,
      eslId: true,
      type: true,
      minute: true,
      match: {
        select: {
          id: true,
          homeTeamId: true,
          awayTeamId: true,
          homeTeam: { select: { name: true } },
          awayTeam: { select: { name: true } },
        },
      },
    },
    take: 80,
  });

  let processed = 0;
  for (const event of events) {
    const userIds = await listFanAudienceForMatch(event.match);
    if (userIds.length === 0) continue;
    const eventKey = goalEventKey(event);
    const versus = `${event.match.homeTeam.name} vs ${event.match.awayTeam.name}`;
    const isOwnGoal = event.type === "OWN_GOAL";
    await enqueueFanNotifications({
      kind: MATCH_GOAL_NOTIFICATION_TYPE,
      userIds,
      title: isOwnGoal ? "⚽ Autogol" : "⚽ Gol",
      body: `${versus}\n\n${isOwnGoal ? "Autogol" : "Gol"} al ${event.minute}'.`,
      shortBody: `${versus} — ${isOwnGoal ? "autogol" : "gol"} al ${event.minute}'`,
      linkUrl: livePathForMatch(event.match.id),
      matchId: event.match.id,
      dedupeKeyForUser: (userId) => goalDedupeKey(eventKey, userId),
      idempotencyKeyForDevice: (userId, deviceId) => goalIdempotencyKey(eventKey, userId, deviceId),
      now,
    });
    processed += 1;
  }

  return { processed };
}

export async function dispatchResultNotifications(now = new Date()) {
  const from = new Date(now.getTime() - RESULT_LOOKBACK_MS);
  const matches = await prisma.match.findMany({
    where: {
      deletedAt: null,
      status: "FINISHED",
      updatedAt: { gte: from },
      competition: { slug: LEONESSA_CUP_SLUG, deletedAt: null },
      AND: [staffSettledMatchWhere(now)],
    },
    select: {
      id: true,
      homeTeamId: true,
      awayTeamId: true,
      homeScore: true,
      awayScore: true,
      homeTeam: { select: { name: true } },
      awayTeam: { select: { name: true } },
    },
    take: 40,
  });

  let processed = 0;
  for (const match of matches) {
    const userIds = await listFanAudienceForMatch(match);
    if (userIds.length === 0) continue;
    const scoreline = `${match.homeTeam.name} ${match.homeScore}–${match.awayScore} ${match.awayTeam.name}`;
    await enqueueFanNotifications({
      kind: MATCH_RESULT_NOTIFICATION_TYPE,
      userIds,
      title: "Partita finita",
      body: scoreline,
      shortBody: scoreline,
      linkUrl: livePathForMatch(match.id),
      matchId: match.id,
      dedupeKeyForUser: (userId) => resultDedupeKey(match.id, userId),
      idempotencyKeyForDevice: (userId, deviceId) => resultIdempotencyKey(match.id, userId, deviceId),
      now,
    });
    processed += 1;
  }

  return { processed };
}

export async function dispatchMarketReminders(now = new Date()) {
  const nextMatch = await prisma.match.findFirst({
    where: {
      deletedAt: null,
      status: "SCHEDULED",
      startAt: { gt: now },
      competition: { slug: LEONESSA_CUP_SLUG, deletedAt: null },
    },
    orderBy: { startAt: "asc" },
    select: { id: true, startAt: true, externalMatchdayId: true },
  });
  if (!nextMatch) return { processed: 0 };

  const round = await resolveFantasyRoundForMatch(nextMatch);
  const dayStart = new Date(
    Date.UTC(
      nextMatch.startAt.getUTCFullYear(),
      nextMatch.startAt.getUTCMonth(),
      nextMatch.startAt.getUTCDate(),
    ),
  );
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const firstOfDay = await prisma.match.findFirst({
    where: {
      deletedAt: null,
      competition: { slug: LEONESSA_CUP_SLUG, deletedAt: null },
      startAt: { gte: dayStart, lt: dayEnd },
    },
    orderBy: { startAt: "asc" },
    select: { startAt: true },
  });
  if (!firstOfDay) return { processed: 0 };

  const marketClosesAt = new Date(
    firstOfDay.startAt.getTime() - MARKET.marketClosesBeforeKickoffMinutes * 60_000,
  );
  if (!inLeadWindow(marketClosesAt, now)) return { processed: 0 };

  const teams = await prisma.fantasyTeam.findMany({
    where: { user: PRODUCTION_FAN_USER_WHERE },
    select: { userId: true },
  });
  const userIds = teams.map((row) => row.userId);
  if (userIds.length === 0) return { processed: 0 };

  await enqueueFanNotifications({
    kind: FANTA_MARKET_NOTIFICATION_TYPE,
    inboxType: "GAMIFICATION",
    userIds,
    title: "Mercato Fanta",
    body: "Il mercato chiude tra circa 2 ore. Controlla la tua rosa.",
    shortBody: "Il mercato Fanta chiude tra circa 2 ore",
    linkUrl: "/fanta",
    dedupeKeyForUser: (userId) => marketDedupeKey(round, userId),
    idempotencyKeyForDevice: (userId, deviceId) => marketIdempotencyKey(round, userId, deviceId),
    now,
  });

  return { processed: 1 };
}

export async function dispatchPredictionDeadlines(now = new Date()) {
  const from = new Date(now.getTime() + REMINDER_LEAD_MS - REMINDER_WINDOW_MS);
  const to = new Date(now.getTime() + REMINDER_LEAD_MS + REMINDER_WINDOW_MS);
  const matches = await prisma.match.findMany({
    where: {
      deletedAt: null,
      status: "SCHEDULED",
      startAt: { gte: from, lte: to },
      competition: { slug: LEONESSA_CUP_SLUG, deletedAt: null },
    },
    select: {
      id: true,
      homeTeamId: true,
      awayTeamId: true,
      homeTeam: { select: { name: true } },
      awayTeam: { select: { name: true } },
    },
    take: 40,
  });

  let processed = 0;
  for (const match of matches) {
    const audience = await listFanAudienceForMatch(match);
    if (audience.length === 0) continue;
    const predicted = await prisma.matchPrediction.findMany({
      where: { matchId: match.id, userId: { in: audience } },
      select: { userId: true },
    });
    const predictedIds = new Set(predicted.map((row) => row.userId));
    const userIds = audience.filter((userId) => !predictedIds.has(userId));
    if (userIds.length === 0) continue;
    const versus = `${match.homeTeam.name} vs ${match.awayTeam.name}`;
    await enqueueFanNotifications({
      kind: PREDICTION_DEADLINE_NOTIFICATION_TYPE,
      inboxType: "MATCH",
      userIds,
      title: "Pronostico in scadenza",
      body: `${versus}\n\nChiudi il pronostico prima del calcio d'inizio.`,
      shortBody: `${versus} — pronostico in scadenza`,
      linkUrl: "/dashboard",
      matchId: match.id,
      dedupeKeyForUser: (userId) => deadlineDedupeKey(match.id, userId),
      idempotencyKeyForDevice: (userId, deviceId) => deadlineIdempotencyKey(match.id, userId, deviceId),
      now,
    });
    processed += 1;
  }

  return { processed };
}

export async function flushFanDeliveries(now = new Date()) {
  return processPendingDeliveries(now);
}
