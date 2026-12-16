import type { LeagueCard } from "@/features/leagues/types/leagues";
import type { PublishedSponsorDto } from "@/features/sponsors/lib/dto";

export type RankingTab = "generale" | "scuole" | "leghe";

export type UserRankingEntry = {
  id: string;
  rank: number;
  name: string;
  school: string;
  initials: string;
  image: string | null;
  level: number;
  xp: number;
  isCurrentUser?: boolean;
};

export type SchoolRankingEntry = {
  id: string;
  rank: number;
  name: string;
  shortName: string;
  logoUrl: string | null;
  teamId: string | null;
  ssp: number;
  isCurrentSchool?: boolean;
};

export type SchoolSupportRankingEntry = {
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

export type RankingData = {
  userRanking: UserRankingEntry[];
  currentUser: UserRankingEntry;
  schoolRanking: SchoolRankingEntry[];
  currentSchool: SchoolRankingEntry;
  supportRanking: SchoolSupportRankingEntry[];
  supportNote: string;
  leagues: LeagueCard[];
  schoolSponsors: PublishedSponsorDto[];
};
