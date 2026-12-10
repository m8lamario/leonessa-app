import "server-only";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { SANDBOX_USER_EMAIL_SUFFIX } from "@/features/sandbox/server/sandbox-scope";
import { prisma } from "@/lib/prisma";

import { rankSchoolSupport, SUPPORT_MIN_VERIFIED_FANS } from "../lib/support-ranking";

const CUP_SLUG = slugForLeonessaCupEdition("runtime");

export type SchoolSupportRankingView = {
  schoolId: string;
  name: string;
  shortName: string;
  logoUrl: string | null;
  primaryColor: string | null;
  score: number;
  rawXp: number;
  verifiedFans: number;
  rank: number;
  eligibleForFirst: boolean;
  listedAtBottom: boolean;
  isCurrentSchool: boolean;
};

export async function getSchoolSupportRanking(currentSchoolId: string | null): Promise<{
  entries: SchoolSupportRankingView[];
  note: string;
}> {
  const competition = await prisma.competition.findUnique({
    where: { slug: CUP_SLUG },
    select: { id: true, startDate: true, endDate: true },
  });
  if (!competition) {
    return { entries: [], note: "Classifica sostegno non disponibile." };
  }

  const schools = await prisma.school.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, shortName: true, logoUrl: true, primaryColor: true },
  });
  if (schools.length === 0) {
    return { entries: [], note: "Nessuna scuola." };
  }

  const [fans, xpRows] = await Promise.all([
    prisma.user.groupBy({
      by: ["schoolId"],
      where: {
        deletedAt: null,
        emailVerified: { not: null },
        schoolId: { not: null },
        NOT: { email: { endsWith: SANDBOX_USER_EMAIL_SUFFIX } },
      },
      _count: { _all: true },
    }),
    prisma.pointTransaction.groupBy({
      by: ["userId"],
      where: {
        type: "XP",
        amount: { gt: 0 },
        createdAt: { gte: competition.startDate, lte: competition.endDate },
        user: {
          deletedAt: null,
          emailVerified: { not: null },
          schoolId: { not: null },
          NOT: { email: { endsWith: SANDBOX_USER_EMAIL_SUFFIX } },
        },
      },
      _sum: { amount: true },
    }),
  ]);

  const fansBySchool = new Map(
    fans.flatMap((row) => (row.schoolId ? [[row.schoolId, row._count._all] as const] : [])),
  );
  const users = await prisma.user.findMany({
    where: { id: { in: xpRows.map((row) => row.userId) } },
    select: { id: true, schoolId: true },
  });
  const schoolOfUser = new Map(users.map((user) => [user.id, user.schoolId] as const));
  const xpBySchool = new Map<string, number>();
  for (const row of xpRows) {
    const schoolId = schoolOfUser.get(row.userId);
    if (!schoolId) continue;
    xpBySchool.set(schoolId, (xpBySchool.get(schoolId) ?? 0) + (row._sum.amount ?? 0));
  }

  const ranked = rankSchoolSupport(
    schools.map((school) => ({
      schoolId: school.id,
      rawXp: xpBySchool.get(school.id) ?? 0,
      verifiedFans: fansBySchool.get(school.id) ?? 0,
    })),
  );
  const schoolMap = new Map(schools.map((school) => [school.id, school] as const));
  const entries = ranked.flatMap((row) => {
    const school = schoolMap.get(row.schoolId);
    if (!school) return [];
    return [
      {
        schoolId: school.id,
        name: school.name,
        shortName: school.shortName,
        logoUrl: school.logoUrl,
        primaryColor: school.primaryColor,
        score: row.score,
        rawXp: row.rawXp,
        verifiedFans: row.verifiedFans,
        rank: row.rank,
        eligibleForFirst: row.eligibleForFirst,
        listedAtBottom: row.listedAtBottom,
        isCurrentSchool: school.id === currentSchoolId,
      },
    ];
  });

  return {
    entries,
    note: `Servono almeno ${SUPPORT_MIN_VERIFIED_FANS} tifosi con email verificata per stare in testa.`,
  };
}
