import "server-only";

import { sandboxUserEmailWhere } from "@/features/sandbox/server/sandbox-scope";
import { formatUserInitials, formatUserName } from "@/features/profile/lib/identity";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import type {
  PredictionLeaderboard,
  PredictionLeaderboardEntry,
  PredictionLeaderboardScope,
} from "../types";

export const PREDICTION_LEADERBOARD_SCOPES = ["general", "school", "friends"] as const;
export type { PredictionLeaderboard, PredictionLeaderboardEntry, PredictionLeaderboardScope };

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export function parseLeaderboardScope(value: unknown): PredictionLeaderboardScope {
  if (value === "general" || value === "school" || value === "friends") return value;
  throw new AppError("BAD_REQUEST", "Ambito classifica non valido.", 400);
}

function parsePage(value: unknown) {
  const n = typeof value === "string" ? Number.parseInt(value, 10) : typeof value === "number" ? value : 1;
  if (!Number.isInteger(n) || n < 1) return 1;
  return n;
}

function parseLimit(value: unknown) {
  const n = typeof value === "string" ? Number.parseInt(value, 10) : typeof value === "number" ? value : DEFAULT_LIMIT;
  if (!Number.isInteger(n) || n < 1) return DEFAULT_LIMIT;
  return Math.min(n, MAX_LIMIT);
}

async function friendIdsFor(userId: string) {
  const follows = await prisma.userFollow.findMany({
    where: { followerId: userId },
    select: { followingId: true },
  });
  return { ids: [userId, ...follows.map((row) => row.followingId)], followCount: follows.length };
}

export async function getPredictionLeaderboard(input: {
  userId: string;
  scope: PredictionLeaderboardScope;
  page?: unknown;
  limit?: unknown;
}): Promise<PredictionLeaderboard> {
  const page = parsePage(input.page);
  const limit = parseLimit(input.limit);
  const viewer = await prisma.user.findUnique({
    where: { id: input.userId },
    select: {
      id: true,
      name: true,
      surname: true,
      schoolId: true,
      school: { select: { shortName: true, name: true } },
    },
  });
  if (!viewer) {
    throw new AppError("NOT_FOUND", "Utente non trovato.", 404);
  }

  const empty = (emptyReason: PredictionLeaderboard["emptyReason"]): PredictionLeaderboard => ({
    scope: input.scope,
    page,
    limit,
    total: 0,
    entries: [],
    currentUser: null,
    emptyReason,
  });

  const userFilter: {
    deletedAt: null;
    id?: { in: string[] };
    schoolId?: string;
    NOT?: ReturnType<typeof sandboxUserEmailWhere>;
  } = {
    deletedAt: null,
    NOT: sandboxUserEmailWhere(),
  };

  if (input.scope === "friends") {
    const friends = await friendIdsFor(input.userId);
    if (friends.followCount === 0) {
      return empty("no_friends");
    }
    userFilter.id = { in: friends.ids };
  }

  if (input.scope === "school") {
    if (!viewer.schoolId) {
      return empty("no_school");
    }
    userFilter.schoolId = viewer.schoolId;
  }

  const grouped = await prisma.matchPrediction.groupBy({
    by: ["userId"],
    where: {
      status: "SETTLED_CORRECT",
      user: userFilter,
    },
    _count: { _all: true },
  });

  grouped.sort((left, right) => {
    if (right._count._all !== left._count._all) return right._count._all - left._count._all;
    return left.userId.localeCompare(right.userId);
  });

  const total = grouped.length;
  const slice = grouped.slice((page - 1) * limit, page * limit);
  const users = slice.length
    ? await prisma.user.findMany({
        where: { id: { in: slice.map((row) => row.userId) } },
        select: {
          id: true,
          name: true,
          surname: true,
          school: { select: { shortName: true, name: true } },
        },
      })
    : [];
  const byId = new Map(users.map((user) => [user.id, user]));

  const entries: PredictionLeaderboardEntry[] = slice.flatMap((row, index) => {
    const user = byId.get(row.userId);
    if (!user) return [];
    return [
      {
        id: user.id,
        rank: (page - 1) * limit + index + 1,
        name: formatUserName(user),
        school: user.school?.shortName ?? user.school?.name ?? "—",
        initials: formatUserInitials(user),
        correct: row._count._all,
        isCurrentUser: user.id === input.userId,
      },
    ];
  });

  const viewerCorrect =
    grouped.find((row) => row.userId === input.userId)?._count._all ??
    (await prisma.matchPrediction.count({
      where: { userId: input.userId, status: "SETTLED_CORRECT" },
    }));
  const higher = grouped.filter((row) => row._count._all > viewerCorrect).length;
  const currentUser: PredictionLeaderboardEntry = {
    id: viewer.id,
    rank: viewerCorrect > 0 || grouped.some((row) => row.userId === viewer.id) ? higher + 1 : higher + 1,
    name: formatUserName(viewer),
    school: viewer.school?.shortName ?? viewer.school?.name ?? "—",
    initials: formatUserInitials(viewer),
    correct: viewerCorrect,
    isCurrentUser: true,
  };

  return {
    scope: input.scope,
    page,
    limit,
    total,
    entries,
    currentUser: input.scope === "friends" && total === 0 ? null : currentUser,
    emptyReason: "none",
  };
}
