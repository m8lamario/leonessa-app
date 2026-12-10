import "server-only";

import { prisma } from "@/lib/prisma";

import { PRODUCTION_FAN_USER_WHERE } from "../lib/fan-audience";

export async function listFanAudienceForMatch(match: {
  id: string;
  homeTeamId: string;
  awayTeamId: string;
}): Promise<string[]> {
  const [followers, fans] = await Promise.all([
    prisma.followedMatch.findMany({
      where: { matchId: match.id, user: PRODUCTION_FAN_USER_WHERE },
      select: { userId: true },
    }),
    prisma.user.findMany({
      where: {
        ...PRODUCTION_FAN_USER_WHERE,
        favoriteTeamId: { in: [match.homeTeamId, match.awayTeamId] },
      },
      select: { id: true },
    }),
  ]);

  return [...new Set([...followers.map((row) => row.userId), ...fans.map((row) => row.id)])];
}
