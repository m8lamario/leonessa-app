import "server-only";

import type { AuthorizationPrincipal } from "@/features/auth/server/principal-service";
import { officialMatchEventsWhere } from "@/features/matches/lib/official-events";
import { LCS_IDENTITY_SELECT } from "@/features/lcs/lib/identity";
import { teamMemberDisplayName } from "@/features/team/lib/display-name";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

export async function getPlayerWorkspace(principal: AuthorizationPrincipal) {
  const teamMemberId = principal.activeAssignment.scope.teamMemberId;
  if (!teamMemberId) {
    throw new AppError("FORBIDDEN", "Nessun profilo giocatore sul contesto attivo.", 403);
  }
  const member = await prisma.teamMember.findFirst({
    where: { id: teamMemberId, leftAt: null },
    select: {
      id: true,
      jerseyNumber: true,
      firstName: true,
      lastName: true,
      isVerifiedPlayer: true,
      user: { select: { name: true, surname: true } },
      ...LCS_IDENTITY_SELECT,
      team: {
        select: {
          id: true,
          name: true,
          school: { select: { name: true, shortName: true } },
          competition: { select: { id: true, name: true, slug: true } },
        },
      },
    },
  });
  if (!member) {
    throw new AppError("NOT_FOUND", "Rosa non trovata.", 404);
  }

  const now = new Date();
  const [upcoming, events, weeklyWins, mvpWins] = await Promise.all([
    prisma.match.findMany({
      where: {
        deletedAt: null,
        status: { in: ["SCHEDULED", "LIVE"] },
        OR: [{ homeTeamId: member.team.id }, { awayTeamId: member.team.id }],
        startAt: { gte: new Date(now.getTime() - 3 * 60 * 60 * 1000) },
      },
      select: {
        id: true,
        startAt: true,
        status: true,
        venue: true,
        homeTeam: { select: { name: true } },
        awayTeam: { select: { name: true } },
      },
      orderBy: { startAt: "asc" },
      take: 8,
    }),
    prisma.matchEvent.findMany({
      where: {
        playerId: member.id,
        ...officialMatchEventsWhere(),
      },
      select: { type: true, minute: true, match: { select: { managedBy: true } } },
    }),
    prisma.fanWeek.count({ where: { winnerPlayerId: member.id } }),
    prisma.matchMvpPoll.count({ where: { winnerPlayerId: member.id } }),
  ]);

  const stats = { goals: 0, assists: 0, yellowCards: 0, redCards: 0, ownGoals: 0 };
  for (const event of events) {
    if (event.type === "GOAL") stats.goals += 1;
    else if (event.type === "ASSIST") stats.assists += 1;
    else if (event.type === "YELLOW_CARD") stats.yellowCards += 1;
    else if (event.type === "RED_CARD") stats.redCards += 1;
    else if (event.type === "OWN_GOAL") stats.ownGoals += 1;
  }

  return {
    memberId: member.id,
    name: teamMemberDisplayName(member),
    jerseyNumber: member.jerseyNumber,
    isVerifiedPlayer: member.isVerifiedPlayer,
    teamName: member.team.name,
    schoolName: member.team.school.name,
    schoolShortName: member.team.school.shortName,
    competitionName: member.team.competition.name,
    stats,
    weeklyWins,
    mvpWins,
    upcoming: upcoming.map((match) => ({
      id: match.id,
      startAt: match.startAt.toISOString(),
      status: match.status,
      venue: match.venue,
      homeTeam: match.homeTeam.name,
      awayTeam: match.awayTeam.name,
    })),
  };
}
