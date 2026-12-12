export type OfficialEventRow = {
  id: string;
  type: string;
  minute: number;
  teamSide: "HOME" | "AWAY" | null;
  source: string;
  voidedAt: string | null;
  playerId: string | null;
  playerName: string | null;
};

export type OfficialRosterPlayer = {
  id: string;
  name: string;
  jerseyNumber: number | null;
};

export type OfficialMatchSnapshot = {
  id: string;
  version: number;
  status: string;
  managedBy: string;
  homeScore: number;
  awayScore: number;
  homeTeam: { id: string; name: string };
  awayTeam: { id: string; name: string };
  venue: string | null;
  startAt: string;
  /** ISO of the last START mutation `createdAt`, else `startAt`. Client default goal minute. */
  liveSince: string;
  finishedAt: string | null;
  canReopen: boolean;
  reopenSecondsLeft: number;
  eslEventCount: number;
  takeoverRequiresAdmin: boolean;
  events: OfficialEventRow[];
  homeRoster: OfficialRosterPlayer[];
  awayRoster: OfficialRosterPlayer[];
};
