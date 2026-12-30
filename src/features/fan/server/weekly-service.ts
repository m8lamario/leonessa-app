import "server-only";

import { previousRomeWeekKey, romeWeekKey } from "@/features/challenges/lib/rome-day";
import { LCS_IDENTITY_SELECT, type LcsIdentitySource } from "@/features/lcs/lib/identity";
import { teamMemberDisplayName } from "@/features/team/lib/display-name";
import { prisma } from "@/lib/prisma";

import { formatRomeWeekRange } from "../lib/week-copy";

const playerNameSelect = {
  jerseyNumber: true,
  firstName: true,
  lastName: true,
  user: { select: { name: true, surname: true } },
  team: { select: { school: { select: { name: true, shortName: true } } } },
  ...LCS_IDENTITY_SELECT,
} as const;

export type WeeklyCandidateView = {
  playerId: string;
  rank: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  eventPoints: number;
  jerseyNumber: number | null;
  fantasyRole: string;
  schoolShortName: string;
  schoolPrimaryColor: string | null;
  initials: string;
  displayName: string;
  teamName: string;
  votes: number;
  percent: number;
};

export type WeeklyFanView = {
  weekKey: string;
  weekLabel: string;
  status: "OPEN" | "CLOSED" | "EMPTY" | "AWAITING_ADMIN" | "MISSING";
  opensAt: string | null;
  closesAt: string | null;
  winnerPlayerId: string | null;
  votedPlayerId: string | null;
  emailVerified: boolean;
  candidates: WeeklyCandidateView[];
  totalVotes: number;
};

export type WeeklyFanPageView = WeeklyFanView & {
  previousClosed: WeeklyFanView | null;
};

type CandidateRow = {
  playerId: string;
  rank: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  eventPoints: number;
  jerseyNumber: number | null;
  fantasyRole: string;
  schoolShortName: string;
  schoolPrimaryColor: string | null;
  initials: string;
  teamName: string;
  player: {
    jerseyNumber: number | null;
    firstName: string | null;
    lastName: string | null;
    user: { name: string | null; surname: string | null } | null;
    team: { school: { name: string | null; shortName: string | null } };
  } & LcsIdentitySource;
};

function displayNameOf(candidate: CandidateRow): string {
  return teamMemberDisplayName(
    {
      ...candidate.player,
      jerseyNumber: candidate.player.jerseyNumber ?? candidate.jerseyNumber,
    },
    "vote",
  );
}

function toCandidateViews(
  candidates: CandidateRow[],
  votes: Array<{ playerId: string }>,
): { candidates: WeeklyCandidateView[]; totalVotes: number } {
  const counts = new Map<string, number>();
  for (const vote of votes) {
    counts.set(vote.playerId, (counts.get(vote.playerId) ?? 0) + 1);
  }
  const totalVotes = votes.length;
  return {
    totalVotes,
    candidates: [...candidates]
      .sort((left, right) => left.rank - right.rank)
      .map((candidate) => {
        const voteCount = counts.get(candidate.playerId) ?? 0;
        return {
          playerId: candidate.playerId,
          rank: candidate.rank,
          goals: candidate.goals,
          assists: candidate.assists,
          yellowCards: candidate.yellowCards,
          redCards: candidate.redCards,
          eventPoints: candidate.eventPoints,
          jerseyNumber: candidate.jerseyNumber,
          fantasyRole: candidate.fantasyRole,
          schoolShortName: candidate.schoolShortName,
          schoolPrimaryColor: candidate.schoolPrimaryColor,
          initials: candidate.initials,
          displayName: displayNameOf(candidate),
          teamName: candidate.teamName,
          votes: voteCount,
          percent: totalVotes === 0 ? 0 : Math.round((voteCount / totalVotes) * 100),
        };
      }),
  };
}

const weekInclude = {
  candidates: {
    include: { player: { select: playerNameSelect } },
    orderBy: { rank: "asc" as const },
  },
  votes: { select: { userId: true, playerId: true } },
};

function toView(
  week: {
    weekKey: string;
    status: WeeklyFanView["status"] | string;
    opensAt: Date;
    closesAt: Date;
    winnerPlayerId: string | null;
    candidates: CandidateRow[];
    votes: Array<{ userId: string; playerId: string }>;
  },
  input: { userId: string; emailVerified: boolean },
): WeeklyFanView {
  const mapped = toCandidateViews(week.candidates, week.votes);
  return {
    weekKey: week.weekKey,
    weekLabel: formatRomeWeekRange(week.weekKey),
    status: week.status as WeeklyFanView["status"],
    opensAt: week.opensAt.toISOString(),
    closesAt: week.closesAt.toISOString(),
    winnerPlayerId: week.winnerPlayerId,
    votedPlayerId: week.votes.find((vote) => vote.userId === input.userId)?.playerId ?? null,
    emailVerified: input.emailVerified,
    ...mapped,
  };
}

function emptyView(weekKey: string, emailVerified: boolean): WeeklyFanView {
  return {
    weekKey,
    weekLabel: formatRomeWeekRange(weekKey),
    status: "MISSING",
    opensAt: null,
    closesAt: null,
    winnerPlayerId: null,
    votedPlayerId: null,
    emailVerified,
    candidates: [],
    totalVotes: 0,
  };
}

export async function getWeeklyFanView(input: {
  userId: string;
  emailVerified: boolean;
  now?: Date;
}): Promise<WeeklyFanPageView> {
  const now = input.now ?? new Date();
  const open = await prisma.fanWeek.findFirst({
    where: { status: "OPEN", opensAt: { lte: now }, closesAt: { gt: now } },
    include: weekInclude,
  });
  const week =
    open ??
    (await prisma.fanWeek.findUnique({
      where: { weekKey: previousRomeWeekKey(now) },
      include: weekInclude,
    })) ??
    (await prisma.fanWeek.findFirst({
      where: { weekKey: romeWeekKey(now) },
      include: weekInclude,
    }));

  if (!week) {
    return { ...emptyView(previousRomeWeekKey(now), input.emailVerified), previousClosed: null };
  }

  const current = toView(week, input);
  const previousClosedRow = await prisma.fanWeek.findFirst({
    where: { status: "CLOSED", weekKey: { not: week.weekKey }, winnerPlayerId: { not: null } },
    orderBy: { closesAt: "desc" },
    include: weekInclude,
  });
  return {
    ...current,
    previousClosed: previousClosedRow ? toView(previousClosedRow, input) : null,
  };
}
