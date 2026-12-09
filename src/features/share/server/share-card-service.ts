import "server-only";

import { getLevelForXP } from "@/features/rewards/levels";
import { getActiveLevelThresholds } from "@/features/rewards/server/economy-levels";
import { formatUserName } from "@/features/profile/lib/identity";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import type {
  FantaShareCardData,
  LevelShareCardData,
  MatchShareCardData,
  ShareCardData,
  ShareCardKind,
} from "../lib/share-card-domain";
import { SHARE_CARD_KINDS } from "../lib/share-card-domain";

const ROLE_LABELS: Record<string, string> = {
  PORTIERE: "Portiere",
  DIFENSORE: "Difensore",
  CENTROCAMPISTA: "Centrocampista",
  ATTACCANTE: "Attaccante",
};

const ROLE_ORDER = ["PORTIERE", "DIFENSORE", "CENTROCAMPISTA", "ATTACCANTE"];

export function parseShareCardKind(value: unknown): ShareCardKind {
  if (typeof value === "string" && (SHARE_CARD_KINDS as readonly string[]).includes(value)) {
    return value as ShareCardKind;
  }
  throw new AppError("BAD_REQUEST", "Tipo di card non valido.", 400);
}

export async function getMatchShareCard(matchId: string): Promise<MatchShareCardData> {
  const match = await prisma.match.findFirst({
    where: { id: matchId, deletedAt: null },
    select: {
      status: true,
      startAt: true,
      homeScore: true,
      awayScore: true,
      homeTeam: { select: { name: true } },
      awayTeam: { select: { name: true } },
      competition: { select: { name: true } },
    },
  });
  if (!match) {
    throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
  }
  return {
    kind: "match",
    homeTeam: match.homeTeam.name,
    awayTeam: match.awayTeam.name,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    competition: match.competition.name,
    status: match.status,
    startAt: match.startAt.toISOString(),
  };
}

export async function getFantaShareCard(userId: string, teamId: string): Promise<FantaShareCardData> {
  const team = await prisma.fantasyTeam.findFirst({
    where: { id: teamId, userId },
    select: {
      name: true,
      totalPoints: true,
      players: {
        select: {
          role: true,
          isCaptain: true,
          player: {
            select: {
              fantasyStat: { select: { totalPoints: true } },
            },
          },
        },
      },
    },
  });
  if (!team) {
    throw new AppError("NOT_FOUND", "Squadra Fanta non trovata.", 404);
  }

  const slots = [...team.players]
    .sort((left, right) => {
      const roleDelta = ROLE_ORDER.indexOf(left.role) - ROLE_ORDER.indexOf(right.role);
      if (roleDelta !== 0) return roleDelta;
      return (right.player.fantasyStat?.totalPoints ?? 0) - (left.player.fantasyStat?.totalPoints ?? 0);
    })
    .map((row) => ({
      role: ROLE_LABELS[row.role] ?? row.role,
      points: row.player.fantasyStat?.totalPoints ?? 0,
      isCaptain: row.isCaptain,
    }));

  return {
    kind: "fanta",
    teamName: team.name,
    totalPoints: team.totalPoints,
    slots,
  };
}

export async function getLevelShareCard(userId: string, targetUserId: string): Promise<LevelShareCardData> {
  if (userId !== targetUserId) {
    throw new AppError("FORBIDDEN", "Puoi condividere solo il tuo livello.", 403);
  }
  const user = await prisma.user.findUnique({
    where: { id: targetUserId, deletedAt: null },
    select: {
      name: true,
      surname: true,
      xpBalance: { select: { xp: true } },
    },
  });
  if (!user) {
    throw new AppError("NOT_FOUND", "Profilo non trovato.", 404);
  }
  const xp = user.xpBalance?.xp ?? 0;
  const thresholds = await getActiveLevelThresholds();
  const level = getLevelForXP(xp, thresholds);
  const levelName = thresholds.find((row) => row.level === level)?.name ?? `Livello ${level}`;
  return {
    kind: "level",
    displayName: formatUserName(user),
    level,
    levelName,
  };
}

export async function getShareCardData(input: {
  userId: string;
  kind: ShareCardKind;
  id: string;
}): Promise<ShareCardData> {
  if (!input.id.trim()) {
    throw new AppError("BAD_REQUEST", "Identificativo card mancante.", 400);
  }
  if (input.kind === "match") {
    return getMatchShareCard(input.id);
  }
  if (input.kind === "fanta") {
    return getFantaShareCard(input.userId, input.id);
  }
  return getLevelShareCard(input.userId, input.id);
}

export async function getPublicMatchShare(matchId: string): Promise<MatchShareCardData | null> {
  try {
    return await getMatchShareCard(matchId);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) return null;
    throw error;
  }
}
