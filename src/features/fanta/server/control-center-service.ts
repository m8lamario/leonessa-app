import "server-only";

import { LCS_FANTASY_ROUND_BASE, LCS_FANTASY_ROUND_RESERVED_END } from "@/features/lcs/lib/event-mapping";
import { LCS_IDENTITY_SELECT } from "@/features/lcs/lib/identity";
import { teamMemberDisplayName } from "@/features/team/lib/display-name";
import { prisma } from "@/lib/prisma";
import { isSandboxMode } from "@/lib/sandbox";
import { AppError } from "@/utils/errors";
import {
  SANDBOX_SLUG,
  assertSandboxFantasyTeam,
  assertSandboxMatch,
  assertSandboxMatchEvent,
  assertSandboxPlayer,
  sandboxUserEmailWhere,
} from "@/features/sandbox/server/sandbox-scope";
import { validateRosterPlayers } from "../lib/lineup-validation";
import { SCORING_RULES, getPlayerMatchBreakdown, type ScorableMatch } from "../lib/scoring-engine";

/** FantasyMatchday has no competitionId (FA4). Keep rows touched by sandbox users only. */
function sandboxMatchdayWhere() {
  const sandboxUser = sandboxUserEmailWhere();
  return {
    AND: [
      {
        NOT: {
          AND: [
            { round: { gte: LCS_FANTASY_ROUND_BASE } },
            { round: { lt: LCS_FANTASY_ROUND_RESERVED_END } },
          ],
        },
      },
      {
        OR: [
          { scores: { some: { fantasyTeam: { user: sandboxUser } } } },
          { lineupConfirmations: { some: { fantasyTeam: { user: sandboxUser } } } },
        ],
      },
    ],
  };
}

export { SCORING_RULES };

export function assertControlCenterEnabled() {
  if (!isSandboxMode()) {
    throw new AppError("FORBIDDEN", "Fanta Control Center disponibile solo in Sandbox.", 403);
  }
}

export async function getControlOverview() {
  assertControlCenterEnabled();
  const competition = await prisma.competition.findUnique({ where: { slug: SANDBOX_SLUG } });
  const sandboxUser = sandboxUserEmailWhere();
  const [matchdays, matches, players, fantasyTeams, scores, stats, lastProcessed] =
    await Promise.all([
      // TODO(FA4): FantasyMatchday is globally unique by round; counts are approximated.
      prisma.fantasyMatchday.count({ where: sandboxMatchdayWhere() }),
      competition
        ? prisma.match.count({ where: { competitionId: competition.id, deletedAt: null } })
        : Promise.resolve(0),
      competition
        ? prisma.teamMember.count({
            where: { team: { competitionId: competition.id }, role: "PLAYER", leftAt: null },
          })
        : Promise.resolve(0),
      prisma.fantasyTeam.count({ where: { user: sandboxUser } }),
      prisma.fantasyScore.count({ where: { fantasyTeam: { user: sandboxUser } } }),
      prisma.fantasyPlayerStat.count({
        where: { player: { team: { competition: { slug: SANDBOX_SLUG } } } },
      }),
      prisma.fantasyProcessedMatch.findFirst({
        where: { match: { competition: { slug: SANDBOX_SLUG } } },
        orderBy: { syncedAt: "desc" },
        select: { syncedAt: true },
      }),
    ]);
  const anomalies = await getAnomalies();
  return {
    sandbox: true,
    competition: competition ? { id: competition.id, name: competition.name } : null,
    counts: { matchdays, matches, players, fantasyTeams, scores, stats },
    lastScoring: lastProcessed?.syncedAt ?? null,
    health: {
      sandbox: Boolean(competition),
      scoring: anomalies.filter((a) => a.area === "scoring").length === 0,
      teams: anomalies.filter((a) => a.area === "teams").length === 0,
      ranking: true,
      market: true,
      profiles: true,
      social: true,
    },
    anomalies,
  };
}

export async function getMatchdays() {
  assertControlCenterEnabled();
  // TODO(FA4): FantasyMatchday has no competitionId; list is approximated.
  return prisma.fantasyMatchday.findMany({
    where: sandboxMatchdayWhere(),
    orderBy: { round: "desc" },
    include: { _count: { select: { scores: true } } },
  });
}

export async function getSandboxMatches() {
  assertControlCenterEnabled();
  const competition = await prisma.competition.findUnique({ where: { slug: SANDBOX_SLUG } });
  if (!competition) return [];
  return prisma.match.findMany({
    where: { competitionId: competition.id, deletedAt: null },
    orderBy: { startAt: "desc" },
    take: 100,
    include: {
      homeTeam: {
        select: {
          name: true,
          members: {
            where: { role: "PLAYER", leftAt: null },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              jerseyNumber: true,
              user: { select: { name: true, surname: true } },
              ...LCS_IDENTITY_SELECT,
            },
          },
        },
      },
      awayTeam: {
        select: {
          name: true,
          members: {
            where: { role: "PLAYER", leftAt: null },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              jerseyNumber: true,
              user: { select: { name: true, surname: true } },
              ...LCS_IDENTITY_SELECT,
            },
          },
        },
      },
      events: {
        include: {
          player: {
            include: { user: { select: { name: true, surname: true } } },
          },
        },
      },
    },
  });
}

export async function getMatchEvents(matchId: string) {
  assertControlCenterEnabled();
  await assertSandboxMatch(matchId);
  const match = await getSandboxMatch(matchId);
  if (!match) throw new AppError("NOT_FOUND", "Partita Sandbox non trovata.", 404);
  return match.events;
}

async function getSandboxMatch(matchId: string) {
  const competition = await prisma.competition.findUnique({
    where: { slug: SANDBOX_SLUG },
    select: { id: true },
  });
  if (!competition) return null;
  return prisma.match.findFirst({
    where: { id: matchId, competitionId: competition.id, deletedAt: null },
    include: {
      homeTeam: { select: { name: true } },
      awayTeam: { select: { name: true } },
      events: {
        include: {
          player: {
            include: { user: { select: { name: true, surname: true } } },
          },
        },
      },
    },
  });
}

export async function createMatchEvent(input: {
  matchId: string;
  type: "GOAL" | "ASSIST" | "YELLOW_CARD" | "RED_CARD" | "OWN_GOAL";
  playerId: string;
  minute: number;
}) {
  assertControlCenterEnabled();
  await assertSandboxMatch(input.matchId);
  await assertSandboxPlayer(input.playerId);
  const match = await getSandboxMatch(input.matchId);
  if (!match) throw new AppError("NOT_FOUND", "Partita Sandbox non trovata.", 404);
  if (!Number.isInteger(input.minute) || input.minute < 0 || input.minute > 120) {
    throw new AppError("BAD_REQUEST", "Il minuto deve essere tra 0 e 120.", 400);
  }
  const player = await prisma.teamMember.findFirst({
    where: {
      id: input.playerId,
      teamId: { in: [match.homeTeamId, match.awayTeamId] },
      role: "PLAYER",
    },
    select: { id: true },
  });
  if (!player) throw new AppError("BAD_REQUEST", "Il giocatore non appartiene alla partita.", 400);
  return prisma.matchEvent.create({
    data: {
      matchId: input.matchId,
      type: input.type,
      playerId: input.playerId,
      minute: input.minute,
    },
  });
}

export async function updateMatchEvent(
  eventId: string,
  input: {
    type: "GOAL" | "ASSIST" | "YELLOW_CARD" | "RED_CARD" | "OWN_GOAL";
    playerId: string;
    minute: number;
  },
) {
  assertControlCenterEnabled();
  await assertSandboxMatchEvent(eventId);
  await assertSandboxPlayer(input.playerId);
  const event = await prisma.matchEvent.findFirst({
    where: { id: eventId, match: { competition: { slug: SANDBOX_SLUG } } },
    include: { match: true },
  });
  if (!event) throw new AppError("NOT_FOUND", "Evento Sandbox non trovato.", 404);
  if (!Number.isInteger(input.minute) || input.minute < 0 || input.minute > 120)
    throw new AppError("BAD_REQUEST", "Il minuto deve essere tra 0 e 120.", 400);
  const player = await prisma.teamMember.findFirst({
    where: {
      id: input.playerId,
      teamId: { in: [event.match.homeTeamId, event.match.awayTeamId] },
      role: "PLAYER",
    },
    select: { id: true },
  });
  if (!player) throw new AppError("BAD_REQUEST", "Il giocatore non appartiene alla partita.", 400);
  return prisma.matchEvent.update({
    where: { id: eventId },
    data: {
      type: input.type,
      playerId: input.playerId,
      minute: input.minute,
    },
  });
}

export async function deleteMatchEvent(eventId: string) {
  assertControlCenterEnabled();
  await assertSandboxMatchEvent(eventId);
  return prisma.matchEvent.delete({ where: { id: eventId } });
}

export async function getScoringInspector(matchId: string) {
  assertControlCenterEnabled();
  await assertSandboxMatch(matchId);
  const match = await getSandboxMatch(matchId);
  if (!match) throw new AppError("NOT_FOUND", "Partita Sandbox non trovata.", 404);
  const players = await prisma.teamMember.findMany({
    where: { teamId: { in: [match.homeTeamId, match.awayTeamId] }, role: "PLAYER", leftAt: null },
    include: {
      user: { select: { name: true, surname: true } },
      team: { select: { school: { select: { name: true, shortName: true } } } },
      fantasyStat: true,
      fantasySelections: {
        select: {
          fantasyTeamId: true,
          isCaptain: true,
          role: true,
          status: true,
          benchOrder: true,
        },
      },
    },
  });
  const substitutions = await prisma.fantasySubstitution.findMany({
    where: { matchId, fantasyTeam: { user: sandboxUserEmailWhere() } },
    orderBy: [{ fantasyTeamId: "asc" }, { sequence: "asc" }],
    include: {
      fantasyTeam: { select: { id: true, name: true } },
      playerOut: {
        include: {
          user: { select: { name: true, surname: true } },
          team: { select: { school: { select: { name: true, shortName: true } } } },
        },
      },
      playerIn: {
        include: {
          user: { select: { name: true, surname: true } },
          team: { select: { school: { select: { name: true, shortName: true } } } },
        },
      },
    },
  });
  const scorable: ScorableMatch = {
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    events: match.events.map((event) => ({
      playerId: event.playerId,
      type: event.type,
    })),
  };

  return {
    match: {
      id: match.id,
      home: match.homeTeam.name,
      away: match.awayTeam.name,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
    },
    rules: SCORING_RULES,
    substitutions: substitutions.map((substitution) => ({
      id: substitution.id,
      fantasyTeamId: substitution.fantasyTeamId,
      fantasyTeamName: substitution.fantasyTeam.name,
      playerOutId: substitution.playerOutId,
      playerOutName: teamMemberDisplayName(substitution.playerOut),
      playerInId: substitution.playerInId,
      playerInName: teamMemberDisplayName(substitution.playerIn),
      reason: substitution.reason,
      sequence: substitution.sequence,
    })),
    players: players.map((player) => {
      const captainSelection = player.fantasySelections.find(
        (selection) => selection.isCaptain && selection.status === "STARTER",
      );
      const fieldedRole = captainSelection?.role ?? player.fantasyRole;
      const scored = getPlayerMatchBreakdown(scorable, player, {
        role: fieldedRole,
        isCaptain: Boolean(captainSelection),
      });
      return {
        playerId: player.id,
        name: teamMemberDisplayName(player),
        role: scored.role,
        lineup: player.fantasySelections.map((selection) => ({
          fantasyTeamId: selection.fantasyTeamId,
          status: selection.status,
          benchOrder: selection.benchOrder,
          isCaptain: selection.isCaptain,
        })),
        events: scored.events.map((event, index) => {
          const source = match.events.filter((item) => item.playerId === player.id)[index];
          return {
            type: event.type,
            minute: source?.minute ?? 0,
            points: event.points,
          };
        }),
        eventPoints: scored.eventPoints,
        resultPoints: scored.resultPoints,
        cleanSheet: scored.cleanSheetPoints,
        basePoints: scored.basePoints,
        captainCount: player.fantasySelections.filter(
          (selection) => selection.isCaptain && selection.status === "STARTER",
        ).length,
        finalPoints: scored.finalPoints,
        stat: player.fantasyStat,
      };
    }),
  };
}

export async function getPlayerInspector(playerId: string) {
  assertControlCenterEnabled();
  await assertSandboxPlayer(playerId);
  const player = await prisma.teamMember.findFirst({
    where: { id: playerId, team: { competition: { slug: SANDBOX_SLUG } } },
    include: {
      user: { select: { name: true, surname: true } },
      team: { include: { school: true } },
      fantasyStat: true,
      valueHistory: { orderBy: { createdAt: "desc" }, take: 20 },
      fantasySelections: { include: { fantasyTeam: { select: { name: true } } } },
    },
  });
  if (!player) throw new AppError("NOT_FOUND", "Giocatore Sandbox non trovato.", 404);
  return player;
}

export async function getTeamInspector(teamId: string) {
  assertControlCenterEnabled();
  await assertSandboxFantasyTeam(teamId);
  const team = await prisma.fantasyTeam.findUnique({
    where: { id: teamId },
    include: {
      user: { select: { name: true, surname: true } },
      players: {
        orderBy: [{ status: "asc" }, { benchOrder: "asc" }],
        include: {
          player: {
            include: { user: { select: { name: true, surname: true } }, fantasyStat: true },
          },
        },
      },
      substitutions: {
        orderBy: [{ createdAt: "desc" }, { sequence: "asc" }],
        take: 50,
        include: {
          match: {
            select: {
              id: true,
              startAt: true,
              homeTeam: { select: { name: true } },
              awayTeam: { select: { name: true } },
            },
          },
          playerOut: {
            include: {
              user: { select: { name: true, surname: true } },
              team: { select: { school: { select: { name: true, shortName: true } } } },
            },
          },
          playerIn: {
            include: {
              user: { select: { name: true, surname: true } },
              team: { select: { school: { select: { name: true, shortName: true } } } },
            },
          },
        },
      },
      scores: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  if (!team) throw new AppError("NOT_FOUND", "Fantasy Team non trovata.", 404);
  return {
    ...team,
    starters: team.players.filter((player) => player.status === "STARTER"),
    bench: team.players.filter((player) => player.status === "BENCH"),
  };
}

export async function getAnomalies() {
  const anomalies: Array<{ area: string; message: string; recordId?: string }> = [];
  const teams = await prisma.fantasyTeam.findMany({
    where: { user: sandboxUserEmailWhere() },
    include: { players: true },
  });
  for (const team of teams) {
    const roster = validateRosterPlayers(team.players, { requireCaptain: true });
    if (!roster.valid) {
      anomalies.push({
        area: "teams",
        message: `${team.name}: ${roster.message ?? "rosa non valida"}`,
        recordId: team.id,
      });
    }
    if (team.budgetLp < 0)
      anomalies.push({ area: "teams", message: `${team.name}: LP negativi`, recordId: team.id });
  }
  const selections = await prisma.fantasyTeamPlayer.findMany({
    where: { fantasyTeam: { user: sandboxUserEmailWhere() } },
    select: { playerId: true },
  });
  const missingStats = await prisma.teamMember.count({
    where: {
      id: { in: selections.map((selection) => selection.playerId) },
      fantasyStat: null,
      team: { competition: { slug: SANDBOX_SLUG } },
    },
  });
  if (missingStats > 0)
    anomalies.push({
      area: "scoring",
      message: `${missingStats} giocatori senza FantasyPlayerStat`,
    });
  return anomalies;
}
