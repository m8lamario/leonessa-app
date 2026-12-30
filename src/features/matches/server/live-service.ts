import "server-only";

import { matchEventLabel } from "@/features/matches/lib/event-labels";
import { officialMatchEventsWhere } from "@/features/matches/lib/official-events";
import { LCS_IDENTITY_SELECT } from "@/features/lcs/lib/identity";
import { teamMemberDisplayName } from "@/features/team/lib/display-name";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

const dateTimeFormatter = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Europe/Rome",
});

export type LiveMatchView = {
  id: string;
  status: "SCHEDULED" | "LIVE" | "FINISHED" | "CANCELLED";
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  venue: string;
  startAt: string;
  schedule: string;
  following: boolean;
  events: Array<{
    id: string;
    type: string;
    minute: number;
    playerName: string | null;
  }>;
};

export async function getLiveMatchView(matchId: string, userId?: string): Promise<LiveMatchView> {
  const match = await prisma.match.findFirst({
    where: { id: matchId, deletedAt: null },
    select: {
      id: true,
      status: true,
      startAt: true,
      venue: true,
      homeScore: true,
      awayScore: true,
      homeTeam: { select: { name: true } },
      awayTeam: { select: { name: true } },
      events: {
        where: officialMatchEventsWhere(),
        select: {
          id: true,
          type: true,
          minute: true,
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
        orderBy: { minute: "asc" },
        take: 40,
      },
    },
  });

  if (!match) {
    throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
  }

  const following = userId
    ? Boolean(
        await prisma.followedMatch.findUnique({
          where: { userId_matchId: { userId, matchId: match.id } },
          select: { id: true },
        }),
      )
    : false;

  return {
    id: match.id,
    status: match.status,
    homeTeam: match.homeTeam.name,
    awayTeam: match.awayTeam.name,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    venue: match.venue ?? "Sede da comunicare",
    startAt: match.startAt.toISOString(),
    schedule: dateTimeFormatter.format(match.startAt),
    following,
    events: match.events.map((event) => ({
      id: event.id,
      type: matchEventLabel(event.type),
      minute: event.minute,
      playerName: event.player ? teamMemberDisplayName(event.player) : null,
    })),
  };
}
