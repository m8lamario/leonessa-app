import "server-only";

import { writeAuditLog } from "@/features/auth/server/audit-service";
import { previousRomeWeekKey, romeWeekBounds, romeWeekKey } from "@/features/challenges/lib/rome-day";
import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { LCS_IDENTITY_SELECT } from "@/features/lcs/lib/identity";
import { teamMemberDisplayName, teamMemberInitials } from "@/features/team/lib/display-name";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import { MVP_ADMIN_MAX_CANDIDATES, MVP_MIN_CANDIDATES, MVP_WINDOW_MS } from "../lib/mvp";
import { WEEKLY_SHORTLIST_MIN, WEEKLY_SHORTLIST_SIZE } from "../lib/shortlist";
import { formatRomeWeekRange } from "../lib/week-copy";
import {
  hydrateAdminCandidates,
  toCandidateCreateData,
  toMvpCandidateCreateData,
} from "./candidate-source";

const CUP_SLUG = slugForLeonessaCupEdition("runtime");

export const FAN_CANDIDATES_LOCKED_MESSAGE =
  "Ci sono già voti: non puoi modificare i candidati. Attendi la chiusura o usa un altro sondaggio.";

export type AdminFanPlayer = {
  id: string;
  name: string;
  initials: string;
  jerseyNumber: number | null;
  teamName: string;
  schoolShortName: string;
  schoolId: string;
  teamId: string;
};

export type AdminFanWeekRow = {
  weekKey: string;
  weekLabel: string;
  status: string;
  voteCount: number;
  locked: boolean;
  candidates: Array<{
    playerId: string;
    name: string;
    initials: string;
    jerseyNumber: number | null;
    teamName: string;
    schoolShortName: string;
    source: string;
  }>;
};

export type AdminFanMatchRow = {
  matchId: string;
  label: string;
  startAt: string;
  finishedAt: string | null;
  pollStatus: string;
  voteCount: number;
  locked: boolean;
  candidates: Array<{
    playerId: string;
    name: string;
    initials: string;
    jerseyNumber: number | null;
    teamName: string;
    schoolShortName: string;
    source: string;
  }>;
};

function uniquePlayerIds(playerIds: string[]) {
  return [...new Set(playerIds.map((id) => id.trim()).filter(Boolean))];
}

export async function searchFanPlayers(input: {
  q?: string;
  teamId?: string;
  schoolId?: string;
  limit?: number;
}): Promise<AdminFanPlayer[]> {
  const q = input.q?.trim() ?? "";
  if (!q && !input.teamId && !input.schoolId) return [];
  const jersey = q && /^\d{1,2}$/.test(q) ? Number(q) : null;
  const rows = await prisma.teamMember.findMany({
    where: {
      role: "PLAYER",
      leftAt: null,
      ...(input.teamId ? { teamId: input.teamId } : {}),
      ...(input.schoolId ? { team: { schoolId: input.schoolId } } : {}),
      ...(q
        ? {
            OR: [
              { user: { name: { contains: q, mode: "insensitive" } } },
              { user: { surname: { contains: q, mode: "insensitive" } } },
              { team: { name: { contains: q, mode: "insensitive" } } },
              { team: { school: { name: { contains: q, mode: "insensitive" } } } },
              { team: { school: { shortName: { contains: q, mode: "insensitive" } } } },
              ...(jersey != null ? [{ jerseyNumber: jersey }] : []),
            ],
          }
        : {}),
    },
    select: {
      id: true,
      jerseyNumber: true,
      firstName: true,
      lastName: true,
      user: { select: { name: true, surname: true } },
      team: {
        select: {
          id: true,
          name: true,
          schoolId: true,
          school: { select: { shortName: true, name: true } },
        },
      },
      ...LCS_IDENTITY_SELECT,
    },
    orderBy: [{ team: { name: "asc" } }, { jerseyNumber: "asc" }],
    take: Math.min(input.limit ?? 20, 20),
  });
  return rows.map((row) => ({
    id: row.id,
    name: teamMemberDisplayName(row, "vote"),
    initials: teamMemberInitials(row),
    jerseyNumber: row.jerseyNumber,
    teamName: row.team.name,
    schoolShortName: row.team.school.shortName,
    schoolId: row.team.schoolId,
    teamId: row.team.id,
  }));
}

export async function getAdminFanOverview(now = new Date()): Promise<{
  weeks: AdminFanWeekRow[];
  matches: AdminFanMatchRow[];
}> {
  const previousKey = previousRomeWeekKey(now);
  const currentKey = romeWeekKey(now);
  const weeks = await prisma.fanWeek.findMany({
    orderBy: { opensAt: "desc" },
    take: 8,
    select: {
      weekKey: true,
      status: true,
      candidates: {
        select: {
          playerId: true,
          initials: true,
          jerseyNumber: true,
          teamName: true,
          schoolShortName: true,
          source: true,
          player: {
            select: {
              jerseyNumber: true,
              firstName: true,
              lastName: true,
              user: { select: { name: true, surname: true } },
              team: { select: { school: { select: { shortName: true, name: true } } } },
              ...LCS_IDENTITY_SELECT,
            },
          },
        },
        orderBy: { rank: "asc" },
      },
      _count: { select: { votes: true } },
    },
  });
  const known = new Set(weeks.map((week) => week.weekKey));
  const extraKeys = [previousKey, currentKey].filter((key) => !known.has(key));
  const weekRows: AdminFanWeekRow[] = weeks.map((week) => ({
    weekKey: week.weekKey,
    weekLabel: formatRomeWeekRange(week.weekKey),
    status: week.status,
    voteCount: week._count.votes,
    locked: week._count.votes > 0,
    candidates: week.candidates.map((candidate) => ({
      playerId: candidate.playerId,
      name: teamMemberDisplayName(
        {
          ...candidate.player,
          jerseyNumber: candidate.player.jerseyNumber ?? candidate.jerseyNumber,
        },
        "vote",
      ),
      initials: candidate.initials,
      jerseyNumber: candidate.jerseyNumber,
      teamName: candidate.teamName,
      schoolShortName: candidate.schoolShortName,
      source: candidate.source,
    })),
  }));
  for (const key of extraKeys) {
    weekRows.unshift({
      weekKey: key,
      weekLabel: formatRomeWeekRange(key),
      status: "MISSING",
      voteCount: 0,
      locked: false,
      candidates: [],
    });
  }

  const matches = await prisma.match.findMany({
    where: {
      deletedAt: null,
      status: "FINISHED",
      competition: { slug: CUP_SLUG, deletedAt: null },
    },
    orderBy: { startAt: "desc" },
    take: 16,
    select: {
      id: true,
      startAt: true,
      finishedAt: true,
      homeTeam: { select: { name: true } },
      awayTeam: { select: { name: true } },
      mvpPoll: {
        select: {
          status: true,
          candidates: {
            select: {
              playerId: true,
              initials: true,
              jerseyNumber: true,
              teamName: true,
              schoolShortName: true,
              source: true,
              player: {
                select: {
                  jerseyNumber: true,
                  firstName: true,
                  lastName: true,
                  user: { select: { name: true, surname: true } },
                  team: { select: { school: { select: { shortName: true, name: true } } } },
                  ...LCS_IDENTITY_SELECT,
                },
              },
            },
          },
          _count: { select: { votes: true } },
        },
      },
    },
  });

  return {
    weeks: weekRows,
    matches: matches.map((match) => ({
      matchId: match.id,
      label: `${match.homeTeam.name} vs ${match.awayTeam.name}`,
      startAt: match.startAt.toISOString(),
      finishedAt: match.finishedAt?.toISOString() ?? null,
      pollStatus: match.mvpPoll?.status ?? "NONE",
      voteCount: match.mvpPoll?._count.votes ?? 0,
      locked: (match.mvpPoll?._count.votes ?? 0) > 0,
      candidates: (match.mvpPoll?.candidates ?? []).map((candidate) => ({
        playerId: candidate.playerId,
        name: teamMemberDisplayName(
          {
            ...candidate.player,
            jerseyNumber: candidate.player.jerseyNumber ?? candidate.jerseyNumber,
          },
          "vote",
        ),
        initials: candidate.initials,
        jerseyNumber: candidate.jerseyNumber,
        teamName: candidate.teamName,
        schoolShortName: candidate.schoolShortName,
        source: candidate.source,
      })),
    })),
  };
}

export async function setWeekCandidates(input: {
  actorId: string;
  weekKey: string;
  playerIds: string[];
  open: boolean;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const playerIds = uniquePlayerIds(input.playerIds);
  if (playerIds.length > WEEKLY_SHORTLIST_SIZE) {
    throw new AppError("BAD_REQUEST", `Massimo ${WEEKLY_SHORTLIST_SIZE} candidati per la settimana.`, 400);
  }
  if (input.open && playerIds.length < WEEKLY_SHORTLIST_MIN) {
    throw new AppError(
      "BAD_REQUEST",
      `Servono almeno ${WEEKLY_SHORTLIST_MIN} candidati per aprire il voto.`,
      400,
    );
  }
  let snapshots;
  try {
    snapshots = await hydrateAdminCandidates(playerIds);
  } catch {
    throw new AppError("BAD_REQUEST", "Uno o più giocatori non esistono.", 400);
  }

  return prisma.$transaction(async (transaction) => {
    let week = await transaction.fanWeek.findUnique({
      where: { weekKey: input.weekKey },
      select: { id: true, status: true, opensAt: true, closesAt: true, _count: { select: { votes: true } } },
    });
    if (week && week._count.votes > 0) {
      throw new AppError("CONFLICT", FAN_CANDIDATES_LOCKED_MESSAGE, 409);
    }
    if (!week) {
      const { end } = romeWeekBounds(input.weekKey);
      week = await transaction.fanWeek.create({
        data: {
          weekKey: input.weekKey,
          status: "AWAITING_ADMIN",
          opensAt: end,
          closesAt: new Date(end.getTime() + 7 * 24 * 60 * 60 * 1000),
        },
        select: { id: true, status: true, opensAt: true, closesAt: true, _count: { select: { votes: true } } },
      });
    }
    await transaction.fanWeekCandidate.deleteMany({ where: { fanWeekId: week.id } });
    if (snapshots.length > 0) {
      await transaction.fanWeekCandidate.createMany({
        data: snapshots.map((snapshot) => ({
          fanWeekId: week.id,
          ...toCandidateCreateData(snapshot),
        })),
      });
    }
    const nextStatus = input.open ? "OPEN" : "AWAITING_ADMIN";
    await transaction.fanWeek.update({
      where: { id: week.id },
      data: {
        status: nextStatus,
        winnerPlayerId: null,
        closedAt: null,
        opensAt: input.open && week.opensAt > now ? now : week.opensAt,
      },
    });
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "UPDATE",
        entityType: "FanWeek",
        entityId: week.id,
        metadata: {
          weekKey: input.weekKey,
          playerIds,
          open: input.open,
          source: "ADMIN",
        },
      },
      transaction,
    );
    return { weekKey: input.weekKey, status: nextStatus, count: snapshots.length };
  });
}

export async function setMvpCandidates(input: {
  actorId: string;
  matchId: string;
  playerIds: string[];
  open: boolean;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const playerIds = uniquePlayerIds(input.playerIds);
  if (playerIds.length > MVP_ADMIN_MAX_CANDIDATES) {
    throw new AppError("BAD_REQUEST", `Massimo ${MVP_ADMIN_MAX_CANDIDATES} candidati MVP.`, 400);
  }
  if (input.open && playerIds.length < MVP_MIN_CANDIDATES) {
    throw new AppError("BAD_REQUEST", `Servono almeno ${MVP_MIN_CANDIDATES} candidati per aprire l'MVP.`, 400);
  }
  const match = await prisma.match.findFirst({
    where: { id: input.matchId, deletedAt: null, competition: { slug: CUP_SLUG, deletedAt: null } },
    select: { id: true, status: true, finishedAt: true },
  });
  if (!match) {
    throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
  }
  if (match.status !== "FINISHED") {
    throw new AppError("CONFLICT", "L'MVP si apre solo a partita finita.", 409);
  }
  let snapshots;
  try {
    snapshots = await hydrateAdminCandidates(playerIds);
  } catch {
    throw new AppError("BAD_REQUEST", "Uno o più giocatori non esistono.", 400);
  }
  const adminWindowEnd = new Date(now.getTime() + MVP_WINDOW_MS);

  return prisma.$transaction(async (transaction) => {
    let poll = await transaction.matchMvpPoll.findUnique({
      where: { matchId: match.id },
      select: { id: true, status: true, _count: { select: { votes: true } } },
    });
    if (poll && poll._count.votes > 0) {
      throw new AppError("CONFLICT", FAN_CANDIDATES_LOCKED_MESSAGE, 409);
    }
    if (!poll) {
      poll = await transaction.matchMvpPoll.create({
        data: {
          matchId: match.id,
          status: "AWAITING_ADMIN",
          opensAt: now,
          closesAt: match.finishedAt
            ? new Date(match.finishedAt.getTime() + MVP_WINDOW_MS)
            : adminWindowEnd,
        },
        select: { id: true, status: true, _count: { select: { votes: true } } },
      });
    }
    await transaction.matchMvpCandidate.deleteMany({ where: { pollId: poll.id } });
    if (snapshots.length > 0) {
      await transaction.matchMvpCandidate.createMany({
        data: snapshots.map((snapshot) => ({
          pollId: poll.id,
          ...toMvpCandidateCreateData(snapshot),
        })),
      });
    }
    const nextStatus = input.open ? "OPEN" : "AWAITING_ADMIN";
    await transaction.matchMvpPoll.update({
      where: { id: poll.id },
      data: {
        status: nextStatus,
        winnerPlayerId: null,
        closedAt: null,
        opensAt: input.open ? now : undefined,
        closesAt: input.open ? adminWindowEnd : undefined,
      },
    });
    await writeAuditLog(
      {
        actorId: input.actorId,
        action: "UPDATE",
        entityType: "MatchMvpPoll",
        entityId: poll.id,
        metadata: {
          matchId: match.id,
          playerIds,
          open: input.open,
          source: "ADMIN",
        },
      },
      transaction,
    );
    return { matchId: match.id, status: nextStatus, count: snapshots.length };
  });
}
