import "server-only";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { getLevelProgress } from "@/features/rewards/levels";
import { getActiveLevelThresholds } from "@/features/rewards/server/economy-levels";
import { prisma } from "@/lib/prisma";

import { partitionBadges, partitionMissions } from "../lib/hub-collections";
import { MISSION_STATUS_LABELS, type HubBadge, type HubData, type HubMission } from "../types";

const LEONESSA_CUP_SLUG = slugForLeonessaCupEdition("runtime");

const dateFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Rome",
});

function formatDate(date: Date) {
  return dateFormatter.format(date).replace(".", "");
}

export async function getHubData(userId: string, schoolId: string | null): Promise<HubData> {
  const [competition, balances] = await Promise.all([
    prisma.competition.findUnique({
      where: { slug: LEONESSA_CUP_SLUG },
      select: { id: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        lpBalance: { select: { balance: true, lifetimeEarned: true } },
        xpBalance: { select: { xp: true } },
      },
    }),
  ]);

  const competitionId = competition?.id ?? null;
  const missionCompetitionFilter = competitionId
    ? { OR: [{ competitionId }, { competitionId: null }] }
    : { competitionId: null };
  const badgeCompetitionFilter = missionCompetitionFilter;

  const [userMissions, catalogBadges, userBadges, currentTeam, referrals] = await Promise.all([
    prisma.userMission.findMany({
      where: {
        userId,
        mission: {
          deletedAt: null,
          ...missionCompetitionFilter,
        },
      },
      select: {
        id: true,
        progress: true,
        status: true,
        completedAt: true,
        mission: {
          select: {
            title: true,
            description: true,
            rewardPoints: true,
            rewardLp: true,
            rewardXp: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.badge.findMany({
      where: {
        deletedAt: null,
        active: true,
        ...badgeCompetitionFilter,
      },
      select: { id: true, name: true, description: true, iconUrl: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.userBadge.findMany({
      where: { userId },
      select: { badgeId: true, earnedAt: true },
    }),
    competitionId && schoolId
      ? prisma.team.findFirst({
          where: { competitionId, schoolId, deletedAt: null },
          select: { id: true },
          orderBy: { createdAt: "asc" },
        })
      : null,
    prisma.referral.findMany({
      where: { referrerId: userId },
      select: { status: true },
    }),
  ]);

  const earnedAtByBadgeId = new Map(userBadges.map((entry) => [entry.badgeId, entry.earnedAt]));
  const mappedMissions: HubMission[] = userMissions.map((userMission) => ({
    id: userMission.id,
    title: userMission.mission.title,
    description: userMission.mission.description,
    reward: userMission.mission.rewardLp || userMission.mission.rewardPoints,
    progress: userMission.progress,
    status: userMission.status,
    statusLabel: MISSION_STATUS_LABELS[userMission.status],
    completedAt: userMission.completedAt ? formatDate(userMission.completedAt) : null,
  }));
  const mappedBadges: HubBadge[] = catalogBadges.map((badge) => {
    const earnedAt = earnedAtByBadgeId.get(badge.id) ?? null;
    return {
      id: badge.id,
      name: badge.name,
      description: badge.description,
      iconUrl: badge.iconUrl,
      earnedAt: earnedAt ? formatDate(earnedAt) : null,
    };
  });

  const { active, completed } = partitionMissions(mappedMissions);
  const { earned, locked } = partitionBadges(mappedBadges);
  const totalLp = balances?.lpBalance?.balance ?? 0;
  const totalXp = balances?.xpBalance?.xp ?? 0;
  const progress = getLevelProgress(totalXp, await getActiveLevelThresholds());

  return {
    pass: {
      lp: totalLp,
      xp: totalXp,
      lifetimeEarned: balances?.lpBalance?.lifetimeEarned ?? 0,
      level: progress.level,
      progressPercent: progress.progressPercent,
      progressXP: progress.progressXP,
      nextLevelXP: progress.nextLevelXP,
      progressLP: progress.progressXP,
      nextLevelLP: progress.nextLevelXP,
      isMaxLevel: progress.isMaxLevel,
      badgeCount: earned.length,
      featuredBadges: earned.slice(0, 4).map((badge) => ({ id: badge.id, name: badge.name })),
    },
    missions: { active, completed },
    badges: { earned, locked },
    explore: { teamId: currentTeam?.id ?? null },
    referral: {
      total: referrals.length,
      pending: referrals.filter(({ status }) => status === "PENDING").length,
      completed: referrals.filter(({ status }) => status === "COMPLETED").length,
    },
  };
}
