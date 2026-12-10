import "server-only";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

const LEONESSA_CUP_SLUG = slugForLeonessaCupEdition("runtime");

export type FanOnboardingTeam = {
  id: string;
  name: string;
  schoolId: string;
  schoolName: string;
  fromUserSchool: boolean;
};

export async function listFanOnboardingTeams(userId: string): Promise<FanOnboardingTeam[]> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { schoolId: true },
  });
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Utente non disponibile.", 401);
  }

  const teams = await prisma.team.findMany({
    where: {
      deletedAt: null,
      competition: { slug: LEONESSA_CUP_SLUG, deletedAt: null },
    },
    select: {
      id: true,
      name: true,
      schoolId: true,
      school: { select: { name: true } },
    },
    orderBy: { name: "asc" },
  });

  const schoolId = user.schoolId;
  return teams
    .map((team) => ({
      id: team.id,
      name: team.name,
      schoolId: team.schoolId,
      schoolName: team.school.name,
      fromUserSchool: Boolean(schoolId && team.schoolId === schoolId),
    }))
    .sort((a, b) => {
      if (a.fromUserSchool !== b.fromUserSchool) return a.fromUserSchool ? -1 : 1;
      return a.name.localeCompare(b.name, "it");
    });
}

export async function getFanOnboardingState(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      favoriteTeamId: true,
      fanOnboardingCompletedAt: true,
      fanOnboardingSkippedAt: true,
    },
  });
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Utente non disponibile.", 401);
  }
  return user;
}

export function needsFanOnboarding(user: {
  fanOnboardingCompletedAt: Date | null;
  fanOnboardingSkippedAt: Date | null;
}) {
  return user.fanOnboardingCompletedAt == null && user.fanOnboardingSkippedAt == null;
}

export async function completeFanOnboarding(
  userId: string,
  input: { favoriteTeamId?: string | null; skipped?: boolean },
) {
  const skipped = input.skipped === true;
  const favoriteTeamId: string | null | undefined = input.favoriteTeamId;

  if (favoriteTeamId) {
    const team = await prisma.team.findFirst({
      where: {
        id: favoriteTeamId,
        deletedAt: null,
        competition: { slug: LEONESSA_CUP_SLUG, deletedAt: null },
      },
      select: { id: true },
    });
    if (!team) {
      throw new AppError("BAD_REQUEST", "La squadra selezionata non è disponibile.", 400);
    }
  }

  const now = new Date();
  const data: {
    favoriteTeamId?: string | null;
    fanOnboardingCompletedAt?: Date;
    fanOnboardingSkippedAt?: Date;
  } = {};

  if (skipped) {
    data.fanOnboardingSkippedAt = now;
    if (favoriteTeamId === null) {
      data.favoriteTeamId = null;
    } else if (typeof favoriteTeamId === "string") {
      data.favoriteTeamId = favoriteTeamId;
    }
  } else {
    data.fanOnboardingCompletedAt = now;
    if (favoriteTeamId === null || typeof favoriteTeamId === "string") {
      data.favoriteTeamId = favoriteTeamId;
    }
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data,
    select: {
      favoriteTeamId: true,
      fanOnboardingCompletedAt: true,
      fanOnboardingSkippedAt: true,
    },
  });

  return user;
}
