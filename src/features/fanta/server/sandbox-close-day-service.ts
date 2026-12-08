import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";
import { getMatchdayRound, getPlayerBasePoints, type ScorableMatch } from "../lib/scoring-engine";
import { assertControlCenterEnabled } from "./control-center-service";
import { evaluateOwnerAchievementsSafely } from "./social-service";
import { applyMatchdayValueAdjustments, valueDeltaFromPoints } from "./value-engine";
import {
  SANDBOX_SLUG,
  assertSandboxMatch,
  attachSandboxMatchday,
  sandboxUserEmailWhere,
} from "@/features/sandbox/server/sandbox-scope";

function toScorableMatch(match: {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  events: Array<{ playerId: string | null; type: string }>;
}): ScorableMatch {
  return {
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    events: match.events.map((event) => ({
      playerId: event.playerId,
      type: event.type,
    })),
  };
}

export async function closeSandboxMatchday(matchId: string, adminId: string) {
  assertControlCenterEnabled();
  await assertSandboxMatch(matchId);
  const result = await prisma.$transaction(
    async (tx) => {
      const match = await tx.match.findFirst({
        where: {
          id: matchId,
          competition: { slug: SANDBOX_SLUG },
          status: "FINISHED",
          deletedAt: null,
        },
        select: { id: true, startAt: true },
      });
      if (!match) {
        throw new AppError("NOT_FOUND", "Partita Sandbox non trovata o non completata.", 404);
      }
      const start = new Date(match.startAt);
      start.setUTCHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 1);
      const matches = await tx.match.findMany({
        where: {
          competition: { slug: SANDBOX_SLUG },
          status: "FINISHED",
          startAt: { gte: start, lt: end },
          deletedAt: null,
        },
        include: { events: true },
      });
      const round = getMatchdayRound(start);
      const closeEntityId = `close-day:${round}`;
      const alreadyClosed = await tx.sandboxAuditLog.findFirst({
        where: { action: "close-day", entityId: closeEntityId },
        select: { id: true },
      });
      if (alreadyClosed) {
        throw new AppError("BAD_REQUEST", "Questa giornata è già stata chiusa.", 400);
      }
      const matchdayId = await attachSandboxMatchday(tx, round);
      const players = await tx.teamMember.findMany({
        where: { team: { competition: { slug: SANDBOX_SLUG } }, role: "PLAYER", leftAt: null },
        select: {
          id: true,
          teamId: true,
          fantasyRole: true,
          fantasyValue: true,
          user: { select: { name: true, surname: true } },
        },
      });
      const points = new Map<string, number>();
      for (const player of players) {
        let total = 0;
        for (const current of matches) {
          if (![current.homeTeamId, current.awayTeamId].includes(player.teamId)) continue;
          total += getPlayerBasePoints(toScorableMatch(current), player);
        }
        points.set(player.id, total);
      }
      const adjustments = players.map((player) => ({
        playerId: player.id,
        oldValue: player.fantasyValue,
        newValue: player.fantasyValue + valueDeltaFromPoints(points.get(player.id) ?? 0),
        points: points.get(player.id) ?? 0,
      }));
      const changed = await applyMatchdayValueAdjustments(
        tx,
        adjustments,
        matchdayId,
        "Chiusura giornata",
        { stampMatchday: false },
      );
      await tx.sandboxAuditLog.create({
        data: {
          adminId,
          action: "close-day",
          entityType: "matchday",
          entityId: closeEntityId,
        },
      });
      return {
        matchdayId,
        matches: matches.length,
        changed,
        breakdown: adjustments.map((item) => ({
          ...item,
          delta: Math.max(5, Math.min(150, item.newValue)) - item.oldValue,
          name: players.find((player) => player.id === item.playerId)?.user,
        })),
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
  const sandboxOwners = await prisma.fantasyTeam.findMany({
    where: { user: sandboxUserEmailWhere() },
    select: { userId: true },
  });
  await Promise.all(sandboxOwners.map((team) => evaluateOwnerAchievementsSafely(team.userId)));
  // Do not call settleDuePredictions: it would settle OPEN predictions (and LP)
  // of real users on any FINISHED/CANCELLED match, including production sentinels.
  return result;
}
