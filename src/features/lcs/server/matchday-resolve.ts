import "server-only";

import type { Prisma } from "@prisma/client";

import { getMatchdayRound } from "@/features/fanta/lib/scoring-engine";
import {
  LCS_FANTASY_ROUND_BASE,
  LCS_FANTASY_ROUND_RESERVED_END,
  reservedFantasyRound,
} from "@/features/lcs/lib/event-mapping";
import { isLcsMatchdayGroupingEnabled } from "@/features/lcs/lib/flags";
import { prisma } from "@/lib/prisma";

const ACTIVE_STATUSES = ["active", "ACTIVE"];
const SCHEDULED_STATUSES = ["scheduled", "SCHEDULED"];
const IGNORED_STATUSES = ["cancelled", "CANCELLED", "draft", "DRAFT"];

type Db = Prisma.TransactionClient | typeof prisma;

async function upsertByRound(client: Db, round: number, startAt: Date) {
  return client.fantasyMatchday.upsert({
    where: { round },
    create: { round, startedAt: startAt, completedAt: startAt },
    update: {
      startedAt: { set: startAt },
      completedAt: { set: startAt },
    },
  });
}

export async function resolveFantasyRoundForMatch(
  match: { startAt: Date; externalMatchdayId?: string | null },
  client: Db = prisma,
): Promise<number> {
  if (!isLcsMatchdayGroupingEnabled() || !match.externalMatchdayId) {
    return getMatchdayRound(match.startAt);
  }
  const day = await client.externalMatchday.findUnique({
    where: { externalMatchdayId: match.externalMatchdayId },
    select: { id: true, fantasyMatchday: { select: { round: true } } },
  });
  if (day?.fantasyMatchday?.round != null) return day.fantasyMatchday.round;
  if (day) {
    const linked = await client.fantasyMatchday.findUnique({
      where: { externalMatchdayId: day.id },
      select: { round: true },
    });
    if (linked) return linked.round;
  }
  return reservedFantasyRound(match.externalMatchdayId);
}

export async function ensureFantasyMatchdayForMatch(
  client: Db,
  match: { startAt: Date; externalMatchdayId?: string | null },
) {
  if (!isLcsMatchdayGroupingEnabled() || !match.externalMatchdayId) {
    return upsertByRound(client, getMatchdayRound(match.startAt), match.startAt);
  }
  const day = await client.externalMatchday.findUnique({
    where: { externalMatchdayId: match.externalMatchdayId },
    select: { id: true, startsAt: true, fantasyMatchday: true },
  });
  if (day?.fantasyMatchday) return day.fantasyMatchday;
  const round = await resolveFantasyRoundForMatch(match, client);
  if (day) {
    const created = await client.fantasyMatchday.upsert({
      where: { round },
      create: {
        round,
        externalMatchdayId: day.id,
        startedAt: day.startsAt ?? match.startAt,
      },
      update: { externalMatchdayId: day.id },
    });
    return created;
  }
  return upsertByRound(client, round, match.startAt);
}

function roundFromExternal(
  day: { externalMatchdayId: string; fantasyMatchday?: { round: number } | null } | null,
) {
  if (!day) return null;
  if (day.fantasyMatchday?.round != null) return day.fantasyMatchday.round;
  return reservedFantasyRound(day.externalMatchdayId);
}

export async function resolveActiveFantasyRound(now = new Date(), client: Db = prisma) {
  if (!isLcsMatchdayGroupingEnabled()) {
    return getMatchdayRound(now);
  }
  const active = await client.externalMatchday.findFirst({
    where: { status: { in: ACTIVE_STATUSES } },
    orderBy: [{ startsAt: "desc" }, { number: "desc" }],
    select: { externalMatchdayId: true, fantasyMatchday: { select: { round: true } } },
  });
  const activeRound = roundFromExternal(active);
  if (activeRound != null) return activeRound;

  const scheduled = await client.externalMatchday.findFirst({
    where: {
      status: { in: SCHEDULED_STATUSES },
      OR: [{ startsAt: { gte: now } }, { startsAt: null }],
    },
    orderBy: [{ startsAt: "asc" }, { number: "asc" }],
    select: { externalMatchdayId: true, fantasyMatchday: { select: { round: true } } },
  });
  const scheduledRound = roundFromExternal(scheduled);
  if (scheduledRound != null) return scheduledRound;
  return getMatchdayRound(now);
}

/** Flag spento: round YYYYMMDD più alto. Flag acceso: giornata attiva o più recente per startsAt. */
export async function findLatestFantasyMatchday(now = new Date(), client: Db = prisma) {
  if (!isLcsMatchdayGroupingEnabled()) {
    return client.fantasyMatchday.findFirst({ orderBy: { round: "desc" } });
  }

  const active = await client.externalMatchday.findFirst({
    where: { status: { in: ACTIVE_STATUSES } },
    orderBy: [{ startsAt: "desc" }, { number: "desc" }],
    select: { fantasyMatchday: true },
  });
  if (active?.fantasyMatchday) return active.fantasyMatchday;

  const recent = await client.externalMatchday.findFirst({
    where: {
      status: { notIn: IGNORED_STATUSES },
      OR: [{ startsAt: { lte: now } }, { startsAt: null }],
    },
    orderBy: [{ startsAt: "desc" }, { number: "desc" }],
    select: { fantasyMatchday: true },
  });
  if (recent?.fantasyMatchday) return recent.fantasyMatchday;

  return client.fantasyMatchday.findFirst({
    where: {
      NOT: {
        AND: [
          { round: { gte: LCS_FANTASY_ROUND_BASE } },
          { round: { lt: LCS_FANTASY_ROUND_RESERVED_END } },
        ],
      },
    },
    orderBy: { round: "desc" },
  });
}
