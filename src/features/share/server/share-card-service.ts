import "server-only";

import { env } from "@/env";
import { getLevelForXP } from "@/features/rewards/levels";
import { getActiveLevelThresholds } from "@/features/rewards/server/economy-levels";
import { formatUserName } from "@/features/profile/lib/identity";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import { formatRomeWeekRange } from "@/features/fan/lib/week-copy";
import { isLcsRosterS2SEnabled } from "@/features/lcs/lib/flags";
import { LCS_IDENTITY_SELECT, resolvePlayerIdentity } from "@/features/lcs/lib/identity";
import {
  listPublishedSponsors,
  resolveLeonessaCupCompetitionId,
} from "@/features/sponsors/server";

import type {
  FantaShareCardData,
  LevelShareCardData,
  MatchShareCardData,
  MvpShareCardData,
  ShareCardData,
  ShareCardKind,
  ShareCardSponsor,
  TeamWeekShareCardData,
  WeekPlayerShareCardData,
} from "../lib/share-card-domain";
import { SHARE_CARD_KINDS, isSponsoredShareCard } from "../lib/share-card-domain";
import { fetchShareCardSponsorLogoDataUrl } from "../lib/share-card-logo";
import { attachShareCardSponsor, publishedToShareCardSponsor } from "../lib/share-card-sponsor";

export async function resolveShareCardSponsor(): Promise<ShareCardSponsor | null> {
  try {
    const competitionId = await resolveLeonessaCupCompetitionId();
    const sponsors = await listPublishedSponsors(
      "SHARE_CARD",
      competitionId ? { competitionId } : undefined,
    );
    return publishedToShareCardSponsor(sponsors);
  } catch (error) {
    logger.warn({ err: error }, "share card sponsor lookup failed");
    return null;
  }
}

async function withShareCardSponsor<T extends ShareCardData>(data: T): Promise<T> {
  if (!isSponsoredShareCard(data)) return data;
  const sponsor = await resolveShareCardSponsor();
  return attachShareCardSponsor(data, sponsor) as T;
}

async function resolvedShareLabel(playerId: string | null | undefined): Promise<string | null> {
  if (!playerId || !isLcsRosterS2SEnabled()) return null;
  const member = await prisma.teamMember.findUnique({
    where: { id: playerId },
    select: {
      jerseyNumber: true,
      firstName: true,
      lastName: true,
      user: { select: { name: true, surname: true } },
      team: { select: { school: { select: { shortName: true, name: true } } } },
      ...LCS_IDENTITY_SELECT,
    },
  });
  if (!member?.externalPlayerId) return null;
  const identity = resolvePlayerIdentity(member, "public_card");
  return identity.showsResolvedName ? identity.label : null;
}

export async function prepareShareCardSponsorLogo<T extends ShareCardData>(data: T): Promise<T> {
  try {
    if (!isSponsoredShareCard(data) || !data.sponsor) return data;
    const logoUrl = await fetchShareCardSponsorLogoDataUrl(data.sponsor.logoUrl, {
      cloudName: env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
    });
    return attachShareCardSponsor(data, { ...data.sponsor, logoUrl }) as T;
  } catch (error) {
    logger.warn({ err: error }, "share card sponsor logo fetch failed");
    if (!isSponsoredShareCard(data) || !data.sponsor) return data;
    return attachShareCardSponsor(data, { ...data.sponsor, logoUrl: null }) as T;
  }
}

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
  return withShareCardSponsor({
    kind: "match",
    homeTeam: match.homeTeam.name,
    awayTeam: match.awayTeam.name,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    competition: match.competition.name,
    status: match.status,
    startAt: match.startAt.toISOString(),
    sponsor: null,
  });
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

export async function getWeekPlayerShareCard(weekKey: string): Promise<WeekPlayerShareCardData> {
  const week = await prisma.fanWeek.findUnique({
    where: { weekKey },
    select: {
      weekKey: true,
      winnerPlayerId: true,
      candidates: {
        select: {
          playerId: true,
          initials: true,
          jerseyNumber: true,
          schoolShortName: true,
          schoolPrimaryColor: true,
        },
      },
    },
  });
  if (!week || !week.winnerPlayerId) {
    throw new AppError("NOT_FOUND", "Giocatore della settimana non disponibile.", 404);
  }
  const winner = week.candidates.find((candidate) => candidate.playerId === week.winnerPlayerId);
  if (!winner) {
    throw new AppError("NOT_FOUND", "Giocatore della settimana non disponibile.", 404);
  }
  const displayLabel = await resolvedShareLabel(week.winnerPlayerId);
  return withShareCardSponsor({
    kind: "week-player",
    weekLabel: formatRomeWeekRange(week.weekKey),
    initials: winner.initials,
    jerseyNumber: winner.jerseyNumber,
    schoolShortName: winner.schoolShortName,
    schoolPrimaryColor: winner.schoolPrimaryColor,
    displayLabel,
    sponsor: null,
  });
}

export async function getTeamWeekShareCard(weekKey: string): Promise<TeamWeekShareCardData> {
  const week = await prisma.fanWeek.findUnique({
    where: { weekKey },
    select: {
      weekKey: true,
      candidates: {
        select: {
          playerId: true,
          initials: true,
          jerseyNumber: true,
          schoolShortName: true,
          schoolPrimaryColor: true,
          fantasyRole: true,
          rank: true,
        },
        orderBy: { rank: "asc" },
      },
    },
  });
  if (!week || week.candidates.length === 0) {
    throw new AppError("NOT_FOUND", "Squadra della settimana non disponibile.", 404);
  }
  const players = [];
  for (const candidate of week.candidates) {
    players.push({
      initials: candidate.initials,
      jerseyNumber: candidate.jerseyNumber,
      schoolShortName: candidate.schoolShortName,
      schoolPrimaryColor: candidate.schoolPrimaryColor,
      role: candidate.fantasyRole,
      displayLabel: await resolvedShareLabel(candidate.playerId),
    });
  }
  return {
    kind: "team-week",
    weekLabel: formatRomeWeekRange(week.weekKey),
    players,
  };
}

export async function getMvpShareCard(matchId: string): Promise<MvpShareCardData> {
  const poll = await prisma.matchMvpPoll.findUnique({
    where: { matchId },
    select: {
      winnerPlayerId: true,
      match: {
        select: {
          homeTeam: { select: { name: true } },
          awayTeam: { select: { name: true } },
        },
      },
      candidates: {
        select: {
          playerId: true,
          initials: true,
          jerseyNumber: true,
          schoolShortName: true,
          schoolPrimaryColor: true,
        },
      },
    },
  });
  if (!poll?.winnerPlayerId) {
    throw new AppError("NOT_FOUND", "MVP non disponibile.", 404);
  }
  const winner = poll.candidates.find((candidate) => candidate.playerId === poll.winnerPlayerId);
  if (!winner) {
    throw new AppError("NOT_FOUND", "MVP non disponibile.", 404);
  }
  const displayLabel = await resolvedShareLabel(poll.winnerPlayerId);
  return withShareCardSponsor({
    kind: "mvp",
    homeTeam: poll.match.homeTeam.name,
    awayTeam: poll.match.awayTeam.name,
    initials: winner.initials,
    jerseyNumber: winner.jerseyNumber,
    schoolShortName: winner.schoolShortName,
    schoolPrimaryColor: winner.schoolPrimaryColor,
    displayLabel,
    sponsor: null,
  });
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
  if (input.kind === "week-player") {
    return getWeekPlayerShareCard(input.id);
  }
  if (input.kind === "team-week") {
    return getTeamWeekShareCard(input.id);
  }
  if (input.kind === "mvp") {
    return getMvpShareCard(input.id);
  }
  return getLevelShareCard(input.userId, input.id);
}

async function publicOrNull<T>(work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof AppError && error.status === 404) return null;
    throw error;
  }
}

export async function getPublicMatchShare(matchId: string): Promise<MatchShareCardData | null> {
  return publicOrNull(() => getMatchShareCard(matchId));
}

export async function getPublicWeekPlayerShare(weekKey: string) {
  return publicOrNull(() => getWeekPlayerShareCard(weekKey));
}

export async function getPublicTeamWeekShare(weekKey: string) {
  return publicOrNull(() => getTeamWeekShareCard(weekKey));
}

export async function getPublicMvpShare(matchId: string) {
  return publicOrNull(() => getMvpShareCard(matchId));
}
