import "server-only";

import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getLevelForXP } from "@/features/rewards/levels";
import { getActiveLevelThresholds } from "@/features/rewards/server/economy-levels";
import { AppError } from "@/utils/errors";

import { formatUserInitials, formatUserName } from "../lib/identity";
import {
  getUserSearchIssue,
  getUserSearchTokens,
  USER_SEARCH_LIMIT,
  USER_SEARCH_MESSAGES,
} from "../lib/user-search";

export type UserSearchResult = {
  id: string;
  name: string;
  initials: string;
  school: string;
  level: number;
  ranking: number | null;
  isCurrentUser: boolean;
};

export async function searchPublicUsers(input: {
  query: string;
  viewerId: string;
  limit?: number;
}): Promise<UserSearchResult[]> {
  const issue = getUserSearchIssue(input.query);
  if (issue) {
    throw new AppError("BAD_REQUEST", USER_SEARCH_MESSAGES[issue], 400);
  }

  const tokens = getUserSearchTokens(input.query);
  const limit = Math.min(Math.max(input.limit ?? USER_SEARCH_LIMIT, 1), USER_SEARCH_LIMIT);

  const [users, thresholds] = await Promise.all([
    prisma.user.findMany({
      where: {
        deletedAt: null,
        AND: tokens.map((token) => ({
          OR: [
            { name: { contains: token, mode: Prisma.QueryMode.insensitive } },
            { surname: { contains: token, mode: Prisma.QueryMode.insensitive } },
          ],
        })),
      },
      select: {
        id: true,
        name: true,
        surname: true,
        school: { select: { shortName: true, name: true } },
        xpBalance: { select: { xp: true } },
      },
      orderBy: [{ surname: "asc" }, { name: "asc" }],
      take: limit,
    }),
    getActiveLevelThresholds(),
  ]);

  const amounts = users.map((user) => user.xpBalance?.xp ?? 0);
  const uniqueAmounts = [...new Set(amounts)];
  const higherCounts =
    uniqueAmounts.length === 0
      ? new Map<number, number>()
      : new Map(
          await Promise.all(
            uniqueAmounts.map(async (xp) => {
              const count = await prisma.userXPBalance.count({
                where: { xp: { gt: xp }, user: { deletedAt: null } },
              });
              return [xp, count] as const;
            }),
          ),
        );

  return users.map((user) => {
    const xp = user.xpBalance?.xp ?? 0;
    return {
      id: user.id,
      name: formatUserName(user),
      initials: formatUserInitials(user),
      school: user.school?.shortName ?? user.school?.name ?? "—",
      level: getLevelForXP(xp, thresholds),
      ranking: (higherCounts.get(xp) ?? 0) + 1,
      isCurrentUser: user.id === input.viewerId,
    };
  });
}
