import "server-only";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { getEventPointsForType } from "@/features/fanta/lib/scoring-engine";
import { officialMatchEventsWhere } from "@/features/matches/lib/official-events";
import { staffGraceCutoff, staffSettledMatchWhere } from "@/features/matches/lib/staff-grace";
import { LCS_IDENTITY_SELECT } from "@/features/lcs/lib/identity";
import { teamMemberInitials } from "@/features/team/lib/display-name";
import { prisma } from "@/lib/prisma";

import { buildWeekShortlist, type WeekPlayerStats } from "../lib/shortlist";

export type FanCandidateSourceKind = "EVENTS" | "ADMIN";

export type CandidateSnapshot = {
  playerId: string;
  rank: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  eventPoints: number;
  jerseyNumber: number | null;
  fantasyRole: string;
  schoolShortName: string;
  schoolPrimaryColor: string | null;
  initials: string;
  teamName: string;
  source: FanCandidateSourceKind;
};

export type WeekBounds = { start: Date; end: Date };

/**
 * Fonte intercambiabile dei candidati fan.
 * Il futuro sync ESL dei giocatori arricchirà EventCandidateSource collegando MatchEvent.playerId; votazioni e UI restano invariate.
 */
export interface CandidateSource {
  weekCandidates(bounds: WeekBounds, now?: Date): Promise<CandidateSnapshot[]>;
  matchCandidates(matchId: string): Promise<CandidateSnapshot[]>;
}

const CUP_SLUG = slugForLeonessaCupEdition("runtime");

const memberSelect = {
  id: true,
  jerseyNumber: true,
  fantasyRole: true,
  firstName: true,
  lastName: true,
  user: { select: { name: true, surname: true } },
  team: { select: { name: true, school: { select: { shortName: true, name: true, primaryColor: true } } } },
  ...LCS_IDENTITY_SELECT,
} as const;

type MemberRow = {
  id: string;
  jerseyNumber: number | null;
  fantasyRole: string;
  firstName: string | null;
  lastName: string | null;
  user: { name: string | null; surname: string | null } | null;
  team: { name: string; school: { shortName: string; name?: string | null; primaryColor: string | null } };
  externalPlayerId?: string | null;
  profileAllowed?: boolean | null;
  statsAllowed?: boolean | null;
  photoAllowed?: boolean | null;
  lcsDisplayLabel?: string | null;
  lcsFullName?: string | null;
  lcsInitials?: string | null;
  lcsVisibilityConfirmedAt?: Date | null;
  erasedAt?: Date | null;
};

const EMPTY_STATS: Pick<WeekPlayerStats, "goals" | "assists" | "yellowCards" | "redCards" | "eventPoints"> = {
  goals: 0,
  assists: 0,
  yellowCards: 0,
  redCards: 0,
  eventPoints: 0,
};

export function snapshotFromMember(
  member: MemberRow,
  stats: Pick<WeekPlayerStats, "goals" | "assists" | "yellowCards" | "redCards" | "eventPoints">,
  rank: number,
  source: FanCandidateSourceKind = "EVENTS",
): CandidateSnapshot {
  return {
    playerId: member.id,
    rank,
    goals: stats.goals,
    assists: stats.assists,
    yellowCards: stats.yellowCards,
    redCards: stats.redCards,
    eventPoints: stats.eventPoints,
    jerseyNumber: member.jerseyNumber,
    fantasyRole: member.fantasyRole,
    schoolShortName: member.team.school.shortName,
    schoolPrimaryColor: member.team.school.primaryColor,
    initials: teamMemberInitials(member),
    teamName: member.team.name,
    source,
  };
}

export async function loadPlayerSnapshots(playerIds: string[]) {
  if (playerIds.length === 0) return new Map<string, MemberRow>();
  const rows = await prisma.teamMember.findMany({
    where: { id: { in: playerIds } },
    select: memberSelect,
  });
  return new Map(rows.map((row) => [row.id, row] as const));
}

export async function snapshotsForPlayerStats(
  stats: WeekPlayerStats[],
  source: FanCandidateSourceKind = "EVENTS",
): Promise<CandidateSnapshot[]> {
  const players = await loadPlayerSnapshots(stats.map((row) => row.playerId));
  return stats.flatMap((row, index) => {
    const member = players.get(row.playerId);
    if (!member) return [];
    return [snapshotFromMember(member, row, index + 1, source)];
  });
}

export async function hydrateAdminCandidates(playerIds: string[]): Promise<CandidateSnapshot[]> {
  const unique = [...new Set(playerIds)];
  const players = await loadPlayerSnapshots(unique);
  const missing = unique.filter((id) => !players.has(id));
  if (missing.length > 0) {
    throw new Error(`Giocatori non trovati: ${missing.join(", ")}`);
  }
  return unique.map((playerId, index) => {
    const member = players.get(playerId);
    if (!member) throw new Error("Giocatore non trovato.");
    return snapshotFromMember(member, EMPTY_STATS, index + 1, "ADMIN");
  });
}

function accumulateMatchStats(events: Array<{ playerId: string | null; type: string }>): WeekPlayerStats[] {
  const byPlayer = new Map<string, WeekPlayerStats>();
  for (const event of events) {
    if (!event.playerId) continue;
    const current = byPlayer.get(event.playerId) ?? {
      playerId: event.playerId,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      eventPoints: 0,
      cards: 0,
    };
    current.eventPoints += getEventPointsForType(event.type);
    if (event.type === "GOAL") current.goals += 1;
    if (event.type === "ASSIST") current.assists += 1;
    if (event.type === "YELLOW_CARD") current.yellowCards += 1;
    if (event.type === "RED_CARD") current.redCards += 1;
    current.cards = current.yellowCards + current.redCards;
    byPlayer.set(event.playerId, current);
  }
  return [...byPlayer.values()].sort(
    (left, right) => right.eventPoints - left.eventPoints || left.playerId.localeCompare(right.playerId),
  );
}

function cupWeekFinishedWhere(bounds: WeekBounds) {
  return {
    deletedAt: null,
    status: "FINISHED" as const,
    startAt: { gte: bounds.start, lt: bounds.end },
    competition: { slug: CUP_SLUG, deletedAt: null },
  };
}

export class EventCandidateSource implements CandidateSource {
  async weekCandidates(bounds: WeekBounds, now = new Date()): Promise<CandidateSnapshot[]> {
    const matches = await prisma.match.findMany({
      where: {
        ...cupWeekFinishedWhere(bounds),
        AND: [staffSettledMatchWhere(now)],
      },
      select: {
        events: { where: officialMatchEventsWhere(), select: { playerId: true, type: true } },
      },
    });
    const shortlist = buildWeekShortlist(matches.flatMap((match) => match.events));
    return snapshotsForPlayerStats(shortlist, "EVENTS");
  }

  async matchCandidates(matchId: string): Promise<CandidateSnapshot[]> {
    const match = await prisma.match.findFirst({
      where: {
        id: matchId,
        deletedAt: null,
        competition: { slug: CUP_SLUG, deletedAt: null },
      },
      select: {
        events: {
          where: { playerId: { not: null }, ...officialMatchEventsWhere() },
          select: { playerId: true, type: true },
        },
      },
    });
    if (!match) return [];
    return snapshotsForPlayerStats(accumulateMatchStats(match.events), "EVENTS");
  }
}

export const eventCandidateSource = new EventCandidateSource();

export async function countFinishedMatchesInWeek(bounds: WeekBounds, now = new Date()): Promise<number> {
  return prisma.match.count({
    where: {
      ...cupWeekFinishedWhere(bounds),
      AND: [staffSettledMatchWhere(now)],
    },
  });
}

/** STAFF matches in the week that are still inside the 5-minute reopen window. */
export async function countStaffMatchesInsideGraceInWeek(
  bounds: WeekBounds,
  now = new Date(),
): Promise<number> {
  return prisma.match.count({
    where: {
      ...cupWeekFinishedWhere(bounds),
      managedBy: "STAFF",
      OR: [{ finishedAt: null }, { finishedAt: { gt: staffGraceCutoff(now) } }],
    },
  });
}

export function toCandidateCreateData(snapshot: CandidateSnapshot) {
  return {
    playerId: snapshot.playerId,
    rank: snapshot.rank,
    goals: snapshot.goals,
    assists: snapshot.assists,
    yellowCards: snapshot.yellowCards,
    redCards: snapshot.redCards,
    eventPoints: snapshot.eventPoints,
    jerseyNumber: snapshot.jerseyNumber,
    fantasyRole: snapshot.fantasyRole,
    schoolShortName: snapshot.schoolShortName,
    schoolPrimaryColor: snapshot.schoolPrimaryColor,
    initials: snapshot.initials,
    teamName: snapshot.teamName,
    source: snapshot.source,
  };
}

export function toMvpCandidateCreateData(snapshot: CandidateSnapshot) {
  return {
    playerId: snapshot.playerId,
    eventPoints: snapshot.eventPoints,
    goals: snapshot.goals,
    yellowCards: snapshot.yellowCards,
    redCards: snapshot.redCards,
    jerseyNumber: snapshot.jerseyNumber,
    fantasyRole: snapshot.fantasyRole,
    schoolShortName: snapshot.schoolShortName,
    schoolPrimaryColor: snapshot.schoolPrimaryColor,
    initials: snapshot.initials,
    teamName: snapshot.teamName,
    source: snapshot.source,
  };
}
