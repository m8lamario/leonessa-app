import "server-only";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { prisma } from "@/lib/prisma";

import { romeDayKey } from "@/features/challenges/lib/rome-day";

import {
  isPredictionCutoffPassed,
  type MatchStatusForPrediction,
} from "../lib/prediction-domain";
import type { DashboardPrediction, LastMatchdayResult, PredictionsPageData } from "../types";

export type { LastMatchdayResult, PredictionsPageData };
import { getCommunityPredictionSplit, getPredictionRewardAmounts } from "./prediction-service";

const LEONESSA_CUP_SLUG = slugForLeonessaCupEdition("runtime");

const dateTimeFormatter = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Europe/Rome",
});

function toMatchStatus(status: MatchStatusForPrediction): MatchStatusForPrediction {
  return status;
}

export async function getPredictionsPageData(
  userId: string,
  now = new Date(),
): Promise<PredictionsPageData> {
  const competition = await prisma.competition.findUnique({
    where: { slug: LEONESSA_CUP_SLUG },
    select: { id: true },
  });
  const rewards = await getPredictionRewardAmounts();
  if (!competition) {
    return {
      openMatches: [],
      lastMatchday: [],
      correctRewardLp: rewards.correctLp,
      incorrectPenaltyLp: rewards.incorrectLp,
    };
  }

  const scheduled = await prisma.match.findMany({
    where: {
      competitionId: competition.id,
      deletedAt: null,
      status: "SCHEDULED",
    },
    select: {
      id: true,
      startAt: true,
      venue: true,
      status: true,
      homeTeam: { select: { name: true } },
      awayTeam: { select: { name: true } },
    },
    orderBy: { startAt: "asc" },
    take: 40,
  });

  const latestFinished = await prisma.match.findFirst({
    where: {
      competitionId: competition.id,
      deletedAt: null,
      status: "FINISHED",
    },
    select: { startAt: true },
    orderBy: { startAt: "desc" },
  });

  let lastFinished: Array<{
    id: string;
    startAt: Date;
    homeScore: number;
    awayScore: number;
    homeTeam: { name: string };
    awayTeam: { name: string };
  }> = [];

  if (latestFinished) {
    const dayKey = romeDayKey(latestFinished.startAt);
    const candidates = await prisma.match.findMany({
      where: {
        competitionId: competition.id,
        deletedAt: null,
        status: "FINISHED",
      },
      select: {
        id: true,
        startAt: true,
        homeScore: true,
        awayScore: true,
        homeTeam: { select: { name: true } },
        awayTeam: { select: { name: true } },
      },
      orderBy: { startAt: "desc" },
      take: 40,
    });
    lastFinished = candidates.filter((match) => romeDayKey(match.startAt) === dayKey);
  }

  const matchIds = [...scheduled.map((match) => match.id), ...lastFinished.map((match) => match.id)];
  const predictions = matchIds.length
    ? await prisma.matchPrediction.findMany({
        where: { userId, matchId: { in: matchIds } },
        select: { matchId: true, choice: true, status: true },
      })
    : [];
  const predictionByMatch = new Map(predictions.map((row) => [row.matchId, row]));
  const followingRows = matchIds.length
    ? await prisma.followedMatch.findMany({
        where: { userId, matchId: { in: matchIds } },
        select: { matchId: true },
      })
    : [];
  const following = new Set(followingRows.map((row) => row.matchId));

  const splits = await Promise.all(scheduled.map((match) => getCommunityPredictionSplit(match.id)));
  const openMatches: DashboardPrediction[] = scheduled.map((match, index) => {
    const prediction = predictionByMatch.get(match.id);
    const cutoffPassed = isPredictionCutoffPassed({
      now,
      startAt: match.startAt,
      matchStatus: toMatchStatus(match.status),
    });
    const status =
      prediction == null
        ? "NONE"
        : cutoffPassed && prediction.status === "OPEN"
          ? "LOCKED"
          : prediction.status;
    return {
      matchId: match.id,
      homeTeam: match.homeTeam.name,
      awayTeam: match.awayTeam.name,
      schedule: dateTimeFormatter.format(match.startAt),
      venue: match.venue ?? "Sede da comunicare",
      startAt: match.startAt.toISOString(),
      matchStatus: match.status,
      following: following.has(match.id),
      editable: !cutoffPassed && (!prediction || prediction.status === "OPEN"),
      choice: prediction?.choice ?? null,
      status,
      correctRewardLp: rewards.correctLp,
      incorrectPenaltyLp: rewards.incorrectLp,
      split: splits[index] ?? null,
    };
  });

  const lastMatchday: LastMatchdayResult[] = lastFinished.map((match) => {
    const prediction = predictionByMatch.get(match.id);
    return {
      matchId: match.id,
      homeTeam: match.homeTeam.name,
      awayTeam: match.awayTeam.name,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      schedule: dateTimeFormatter.format(match.startAt),
      choice: prediction?.choice ?? null,
      status: prediction?.status ?? "NONE",
    };
  });

  return {
    openMatches,
    lastMatchday,
    correctRewardLp: rewards.correctLp,
    incorrectPenaltyLp: rewards.incorrectLp,
  };
}
