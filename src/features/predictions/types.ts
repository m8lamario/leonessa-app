import type { MatchPredictionChoice } from "./lib/prediction-domain";

export type PredictionLeaderboardScope = "general" | "school" | "friends";

export type PredictionLeaderboardEntry = {
  id: string;
  rank: number;
  name: string;
  school: string;
  initials: string;
  correct: number;
  isCurrentUser: boolean;
};

export type PredictionLeaderboard = {
  scope: PredictionLeaderboardScope;
  page: number;
  limit: number;
  total: number;
  entries: PredictionLeaderboardEntry[];
  currentUser: PredictionLeaderboardEntry | null;
  emptyReason: "none" | "no_friends" | "no_school";
};

export type LastMatchdayResult = {
  matchId: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  schedule: string;
  choice: MatchPredictionChoice | null;
  status: "NONE" | "OPEN" | "LOCKED" | "SETTLED_CORRECT" | "SETTLED_WRONG" | "VOID";
};

export type PredictionsPageData = {
  openMatches: DashboardPrediction[];
  lastMatchday: LastMatchdayResult[];
  correctRewardLp: number;
  incorrectPenaltyLp: number;
};

export type DashboardPrediction = {
  matchId: string;
  homeTeam: string;
  awayTeam: string;
  schedule: string;
  venue: string;
  startAt: string;
  matchStatus: "SCHEDULED" | "LIVE" | "FINISHED" | "CANCELLED";
  following: boolean;
  editable: boolean;
  choice: MatchPredictionChoice | null;
  status: "NONE" | "OPEN" | "LOCKED" | "SETTLED_CORRECT" | "SETTLED_WRONG" | "VOID";
  correctRewardLp: number;
  incorrectPenaltyLp: number;
  split: { total: number; homePercent: number; awayPercent: number } | null;
};
