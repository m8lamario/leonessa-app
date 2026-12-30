export type OfficialEventRow = {
  id: string;
  type: string;
  minute: number;
  teamSide: "HOME" | "AWAY" | null;
  source: string;
  voidedAt: string | null;
  playerId: string | null;
  playerName: string | null;
  /** TeamMember id of the live child ASSIST, if any. */
  assistPlayerId: string | null;
  /** Display name of the live child ASSIST. */
  assistName: string | null;
  /** Alias of `assistName` for the console list. */
  assist: string | null;
};

export type OfficialRosterPlayer = {
  id: string;
  name: string;
  jerseyNumber: number | null;
};

export type OfficialMatchSnapshot = {
  id: string;
  /** STAFF: `Match.version`. LCS: `Match.lcsVersion` (expectedVersion dei comandi live). */
  version: number;
  status: string;
  managedBy: string;
  /** Server-only flags snapshot: LCS + staff live + live commands. Mai letto da env nel client. */
  lcsLiveControlsEnabled: boolean;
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
