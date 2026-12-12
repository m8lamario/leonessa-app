import "server-only";

import { Prisma } from "@prisma/client";

import { syncLeonessaCupRespectingStaffGrace } from "@/features/matches/server/ranking-after-grace";
import { officialMatchEventsWhere } from "@/features/matches/lib/official-events";
import { staffSettledMatchWhere } from "@/features/matches/lib/staff-grace";
import {
  SANDBOX_SLUG,
  attachSandboxMatchday,
  sandboxUserEmailWhere,
} from "@/features/sandbox/server/sandbox-scope";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { resolveEffectiveLineup } from "../lib/lineup-resolver";
import { computeMatchScoring, getMatchdayRound, type ScorableMatch } from "../lib/scoring-engine";
import { getPlayedPlayerIdsForMatch } from "./participation-provider";
import { evaluateScoringAchievementsSafely } from "./social-service";

type ScoringMatch = Prisma.MatchGetPayload<{
  include: { events: true };
}>;

function toScorableMatch(match: ScoringMatch): ScorableMatch {
  const events = match.events.filter((event) => {
    if (event.voidedAt) return false;
    if (match.managedBy === "STAFF" && event.source === "ESL") return false;
    return true;
  });
  return {
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    events: events.map((event) => ({
      playerId: event.playerId,
      type: event.type,
    })),
  };
}

export type ProcessMatchOptions = {
  /** Override participation. `undefined` uses the default provider. */
  playedPlayerIds?: Set<string> | null;
  /** Opt-in sandbox dataset. Default keeps production upsert and unscoped team writes. */
  dataset?: "sandbox";
};

export async function processMatch(
  transaction: Prisma.TransactionClient,
  match: ScoringMatch,
  options?: ProcessMatchOptions,
) {
  const claim = await transaction.fantasyProcessedMatch.create({ data: { matchId: match.id } });
  const round = getMatchdayRound(match.startAt);
  const sandboxDataset = options?.dataset === "sandbox";
  let matchdayId: string;
  if (sandboxDataset) {
    matchdayId = await attachSandboxMatchday(transaction, round);
  } else {
    const matchday = await transaction.fantasyMatchday.upsert({
      where: { round },
      create: { round, startedAt: match.startAt, completedAt: match.startAt },
      update: {
        startedAt: { set: match.startAt },
        completedAt: { set: match.startAt },
      },
    });
    matchdayId = matchday.id;
  }
  const teamIds = [match.homeTeamId, match.awayTeamId];
  const players = await transaction.teamMember.findMany({
    where: { teamId: { in: teamIds }, role: "PLAYER", leftAt: null },
    select: { id: true, teamId: true, fantasyRole: true },
  });
  const matchPlayerIds = new Set(players.map((player) => player.id));
  const fantasyTeams = await transaction.fantasyTeam.findMany({
    where: {
      players: { some: { playerId: { in: [...matchPlayerIds] } } },
      ...(sandboxDataset ? { user: sandboxUserEmailWhere() } : {}),
    },
    include: {
      players: {
        select: {
          playerId: true,
          role: true,
          isCaptain: true,
          status: true,
          benchOrder: true,
        },
      },
    },
  });

  const playedPlayerIds =
    options && "playedPlayerIds" in options
      ? (options.playedPlayerIds ?? null)
      : await getPlayedPlayerIdsForMatch(match.id);

  const teamsForScoring = fantasyTeams.map((team) => {
    const resolved = resolveEffectiveLineup(
      team.players.map((player) => ({
        playerId: player.playerId,
        role: player.role,
        status: player.status,
        isCaptain: player.isCaptain,
        benchOrder: player.benchOrder,
      })),
      matchPlayerIds,
      playedPlayerIds,
    );
    return { team, resolved };
  });

  for (const { team, resolved } of teamsForScoring) {
    if (resolved.substitutions.length === 0) continue;
    await transaction.fantasySubstitution.createMany({
      data: resolved.substitutions.map((substitution) => ({
        fantasyTeamId: team.id,
        matchId: match.id,
        playerOutId: substitution.playerOutId,
        playerInId: substitution.playerInId,
        reason: substitution.reason,
        sequence: substitution.sequence,
      })),
      skipDuplicates: true,
    });
  }

  const scored = computeMatchScoring(
    toScorableMatch(match),
    players,
    teamsForScoring.map(({ team, resolved }) => ({
      id: team.id,
      players: resolved.effective,
    })),
  );

  const sandboxStatPlayerIds = sandboxDataset
    ? new Set(
        (
          await transaction.teamMember.findMany({
            where: {
              id: { in: players.map((player) => player.id) },
              team: { competition: { slug: SANDBOX_SLUG } },
            },
            select: { id: true },
          })
        ).map((player) => player.id),
      )
    : null;

  let pointsAssigned = 0;
  for (const teamScore of scored.teamPoints) {
    await transaction.fantasyScore.upsert({
      where: {
        fantasyTeamId_matchdayId: {
          fantasyTeamId: teamScore.fantasyTeamId,
          matchdayId,
        },
      },
      create: {
        fantasyTeamId: teamScore.fantasyTeamId,
        matchdayId,
        points: teamScore.points,
      },
      update: { points: { increment: teamScore.points } },
    });
    if (teamScore.points !== 0) {
      await transaction.fantasyTeam.update({
        where: { id: teamScore.fantasyTeamId },
        data: { totalPoints: { increment: teamScore.points } },
      });
    }
    pointsAssigned += teamScore.points;
  }

  for (const playerScore of scored.playerPoints) {
    if (sandboxStatPlayerIds && !sandboxStatPlayerIds.has(playerScore.playerId)) continue;
    await transaction.fantasyPlayerStat.upsert({
      where: { playerId: playerScore.playerId },
      create: {
        playerId: playerScore.playerId,
        matches: 1,
        totalPoints: playerScore.points,
        ...playerScore.delta,
      },
      update: {
        matches: { increment: 1 },
        totalPoints: { increment: playerScore.points },
        goals: { increment: playerScore.delta.goals },
        assists: { increment: playerScore.delta.assists },
        yellowCards: { increment: playerScore.delta.yellowCards },
        redCards: { increment: playerScore.delta.redCards },
      },
    });
  }

  return {
    matchId: claim.matchId,
    events: match.events.length,
    pointsAssigned,
    affectedUserIds: [...new Set(fantasyTeams.map((team) => team.userId))],
    matchdayId,
    substitutions: teamsForScoring.reduce(
      (total, item) => total + item.resolved.substitutions.length,
      0,
    ),
  };
}

export type FantasyScoringSyncResult = {
  matchesRetrieved: number;
  matchesProcessed: number;
  eventsProcessed: number;
  pointsAssigned: number;
  durationMs: number;
};

export async function syncFantasyScoring(): Promise<FantasyScoringSyncResult> {
  const startedAt = Date.now();
  const cupSync = await syncLeonessaCupRespectingStaffGrace();
  const matches = await prisma.match.findMany({
    where: {
      competitionId: cupSync.competitionId || undefined,
      status: "FINISHED",
      deletedAt: null,
      fantasyProcessedMatch: null,
      AND: [staffSettledMatchWhere()],
    },
    include: { events: { where: officialMatchEventsWhere() } },
    orderBy: { startAt: "asc" },
  });
  let matchesProcessed = 0;
  let eventsProcessed = 0;
  let pointsAssigned = 0;

  const scoredUserIds: string[] = [];
  for (const match of matches) {
    try {
      const result = await prisma.$transaction((transaction) => processMatch(transaction, match), {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
      matchesProcessed += 1;
      eventsProcessed += result.events;
      pointsAssigned += result.pointsAssigned;
      scoredUserIds.push(...result.affectedUserIds);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        continue;
      }
      throw error;
    }
  }
  await evaluateScoringAchievementsSafely(scoredUserIds);

  const result = {
    matchesRetrieved: cupSync.matchesRetrieved,
    matchesProcessed,
    eventsProcessed,
    pointsAssigned,
    durationMs: Date.now() - startedAt,
  };
  logger.info(result, "Fantasy scoring sync completed");
  return result;
}

export async function getFantasyScoringStatus() {
  const [lastProcessedMatch, processedMatches, fantasyUsers, fantasyPlayers] = await Promise.all([
    prisma.fantasyProcessedMatch.findFirst({
      orderBy: { syncedAt: "desc" },
      select: { syncedAt: true },
    }),
    prisma.fantasyProcessedMatch.count(),
    prisma.fantasyTeam.count(),
    prisma.fantasyPlayerStat.count(),
  ]);

  return {
    lastSyncedAt: lastProcessedMatch?.syncedAt ?? null,
    processedMatches,
    fantasyUsers,
    fantasyPlayers,
  };
}
