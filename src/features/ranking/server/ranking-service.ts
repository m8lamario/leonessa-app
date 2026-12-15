import "server-only";

import { LEONESSA_CUP_SLUG } from "@/features/cup/server";
import { getSchoolSupportRanking } from "@/features/fan/server";
import { getPublishedLeagues } from "@/features/leagues/server";
import { getPublishedSponsors } from "@/features/sponsors/server";
import { formatUserInitials, formatUserName } from "@/features/profile/lib/identity";
import { getLevelForXP } from "@/features/rewards/levels";
import { getActiveLevelThresholds } from "@/features/rewards/server/economy-levels";
import { prisma } from "@/lib/prisma";

import type { RankingData, SchoolRankingEntry, UserRankingEntry } from "../types/ranking";

const USER_RANKING_LIMIT = 50;

function toUserEntry(
  user: {
    id: string;
    name: string | null;
    surname: string | null;
    image: string | null;
    school: { shortName: string; name: string } | null;
  },
  rank: number,
  xp: number,
  currentUserId: string,
  level: number,
): UserRankingEntry {
  return {
    id: user.id,
    rank,
    name: formatUserName(user),
    school: user.school?.shortName ?? user.school?.name ?? "—",
    initials: formatUserInitials(user),
    image: user.image,
    level,
    xp,
    isCurrentUser: user.id === currentUserId,
  };
}

export async function getRankingData(userId: string): Promise<RankingData> {
  const [user, topUsersWithXp, leagues, competition, thresholds] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        surname: true,
        image: true,
        schoolId: true,
        school: { select: { id: true, name: true, shortName: true, logoUrl: true } },
        xpBalance: { select: { xp: true } },
      },
    }),
    prisma.userXPBalance.findMany({
      where: { user: { deletedAt: null } },
      orderBy: [{ xp: "desc" }, { createdAt: "asc" }],
      take: USER_RANKING_LIMIT,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            surname: true,
            image: true,
            school: { select: { shortName: true, name: true } },
          },
        },
      },
    }),
    getPublishedLeagues(userId),
    prisma.competition.findUnique({
      where: { slug: LEONESSA_CUP_SLUG },
      select: { id: true },
    }),
    getActiveLevelThresholds(),
  ]);

  const userXp = user?.xpBalance?.xp ?? 0;
  const higherXpCount = await prisma.userXPBalance.count({
    where: {
      xp: { gt: userXp },
      user: { deletedAt: null },
    },
  });

  const userRanking: UserRankingEntry[] = topUsersWithXp.map((item, index) =>
    toUserEntry(item.user, index + 1, item.xp, userId, getLevelForXP(item.xp, thresholds)),
  );

  const currentUser: UserRankingEntry = user
    ? toUserEntry(user, higherXpCount + 1, userXp, userId, getLevelForXP(userXp, thresholds))
    : {
        id: userId,
        rank: higherXpCount + 1,
        name: "Tifoso",
        school: "—",
        initials: "T",
        image: null,
        level: getLevelForXP(userXp, thresholds),
        xp: userXp,
        isCurrentUser: true,
      };

  const [schoolsWithSupport, teams, supportBoard, schoolSponsors] = await Promise.all([
    prisma.school.findMany({
      where: { deletedAt: null },
      include: { supportBalance: true },
      orderBy: [{ supportBalance: { points: "desc" } }, { name: "asc" }],
    }),
    competition
      ? prisma.team.findMany({
          where: { competitionId: competition.id, deletedAt: null },
          select: { id: true, schoolId: true },
        })
      : Promise.resolve([]),
    getSchoolSupportRanking(user?.schoolId ?? null),
    getPublishedSponsors("SCHOOL_RANKING", competition ? { competitionId: competition.id } : undefined),
  ]);

  const teamBySchoolId = new Map(teams.map((team) => [team.schoolId, team.id]));

  const schoolRanking: SchoolRankingEntry[] = schoolsWithSupport.map((sch, index) => ({
    id: sch.id,
    rank: index + 1,
    name: sch.name,
    shortName: sch.shortName,
    logoUrl: sch.logoUrl,
    teamId: teamBySchoolId.get(sch.id) ?? null,
    ssp: sch.supportBalance?.points ?? 0,
    isCurrentSchool: sch.id === user?.schoolId,
  }));

  const userSchoolIndex = schoolRanking.findIndex((school) => school.isCurrentSchool);
  const currentSchool: SchoolRankingEntry =
    userSchoolIndex >= 0
      ? schoolRanking[userSchoolIndex]
      : {
          id: user?.schoolId ?? "none",
          rank: schoolRanking.length + 1,
          name: user?.school?.name ?? "Nessuna scuola",
          shortName: user?.school?.shortName ?? "—",
          logoUrl: user?.school?.logoUrl ?? null,
          teamId: user?.schoolId ? (teamBySchoolId.get(user.schoolId) ?? null) : null,
          ssp: 0,
          isCurrentSchool: true,
        };

  return {
    userRanking,
    currentUser,
    schoolRanking,
    currentSchool,
    supportRanking: supportBoard.entries,
    supportNote: supportBoard.note,
    leagues,
    schoolSponsors,
  };
}
