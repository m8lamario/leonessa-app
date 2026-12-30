import "server-only";

import { LCS_IDENTITY_SELECT } from "@/features/lcs/lib/identity";
import { teamMemberDisplayName } from "@/features/team/lib/display-name";
import { prisma } from "@/lib/prisma";

import { FAN_FALLBACK_AWAY, FAN_FALLBACK_HOME, schoolTint } from "../lib/school-color";

export type LiveSupportSide = {
  name: string;
  shortName: string;
  color: string;
  logoUrl: string | null;
  votes: number;
  percent: number;
};

export type LiveSupportView = {
  open: boolean;
  choice: "HOME" | "AWAY" | null;
  home: LiveSupportSide;
  away: LiveSupportSide;
  total: number;
};

export type LiveMvpCandidateView = {
  playerId: string;
  initials: string;
  displayName: string;
  jerseyNumber: number | null;
  schoolShortName: string;
  schoolPrimaryColor: string | null;
  teamName: string;
  votes: number;
  percent: number;
};

export type LiveMvpView = {
  status: "OPEN" | "CLOSED" | "SKIPPED" | "AWAITING_ADMIN" | "NONE";
  opensAt: string | null;
  closesAt: string | null;
  winnerPlayerId: string | null;
  votedPlayerId: string | null;
  candidates: LiveMvpCandidateView[];
  totalVotes: number;
};

export async function getLiveSupportView(
  matchId: string,
  userId: string,
  now = new Date(),
): Promise<LiveSupportView | null> {
  const match = await prisma.match.findFirst({
    where: { id: matchId, deletedAt: null },
    select: {
      status: true,
      startAt: true,
      homeTeam: {
        select: {
          name: true,
          school: { select: { shortName: true, primaryColor: true, logoUrl: true } },
        },
      },
      awayTeam: {
        select: {
          name: true,
          school: { select: { shortName: true, primaryColor: true, logoUrl: true } },
        },
      },
      supportVotes: { select: { userId: true, choice: true } },
    },
  });
  if (!match) return null;
  const total = match.supportVotes.length;
  const homeVotes = match.supportVotes.filter((vote) => vote.choice === "HOME").length;
  const awayVotes = total - homeVotes;
  return {
    open: match.status === "SCHEDULED" && match.startAt > now,
    choice: match.supportVotes.find((vote) => vote.userId === userId)?.choice ?? null,
    home: {
      name: match.homeTeam.name,
      shortName: match.homeTeam.school.shortName,
      color: schoolTint(match.homeTeam.school.primaryColor, FAN_FALLBACK_HOME),
      logoUrl: match.homeTeam.school.logoUrl,
      votes: homeVotes,
      percent: total === 0 ? 50 : Math.round((homeVotes / total) * 100),
    },
    away: {
      name: match.awayTeam.name,
      shortName: match.awayTeam.school.shortName,
      color: schoolTint(match.awayTeam.school.primaryColor, FAN_FALLBACK_AWAY),
      logoUrl: match.awayTeam.school.logoUrl,
      votes: awayVotes,
      percent: total === 0 ? 50 : 100 - Math.round((homeVotes / total) * 100),
    },
    total,
  };
}

export async function getLiveMvpView(matchId: string, userId: string): Promise<LiveMvpView> {
  const poll = await prisma.matchMvpPoll.findUnique({
    where: { matchId },
    select: {
      status: true,
      opensAt: true,
      closesAt: true,
      winnerPlayerId: true,
      candidates: {
        select: {
          playerId: true,
          initials: true,
          jerseyNumber: true,
          schoolShortName: true,
          schoolPrimaryColor: true,
          teamName: true,
          player: {
            select: {
              jerseyNumber: true,
              firstName: true,
              lastName: true,
              user: { select: { name: true, surname: true } },
              team: { select: { school: { select: { shortName: true, name: true } } } },
              ...LCS_IDENTITY_SELECT,
            },
          },
        },
      },
      votes: { select: { userId: true, playerId: true } },
    },
  });
  if (!poll) {
    return {
      status: "NONE",
      opensAt: null,
      closesAt: null,
      winnerPlayerId: null,
      votedPlayerId: null,
      candidates: [],
      totalVotes: 0,
    };
  }
  const totalVotes = poll.votes.length;
  const counts = new Map<string, number>();
  for (const vote of poll.votes) {
    counts.set(vote.playerId, (counts.get(vote.playerId) ?? 0) + 1);
  }
  return {
    status: poll.status,
    opensAt: poll.opensAt.toISOString(),
    closesAt: poll.closesAt.toISOString(),
    winnerPlayerId: poll.winnerPlayerId,
    votedPlayerId: poll.votes.find((vote) => vote.userId === userId)?.playerId ?? null,
    totalVotes,
    candidates: poll.candidates.map((candidate) => {
      const votes = counts.get(candidate.playerId) ?? 0;
      return {
        playerId: candidate.playerId,
        initials: candidate.initials,
        displayName: teamMemberDisplayName({
          ...candidate.player,
          jerseyNumber: candidate.player.jerseyNumber ?? candidate.jerseyNumber,
        }, "vote"),
        jerseyNumber: candidate.jerseyNumber,
        schoolShortName: candidate.schoolShortName,
        schoolPrimaryColor: candidate.schoolPrimaryColor,
        teamName: candidate.teamName,
        votes,
        percent: totalVotes === 0 ? 0 : Math.round((votes / totalVotes) * 100),
      };
    }),
  };
}
