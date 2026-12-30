export type LcsCompetition = {
  id: string;
  slug: string;
  name: string;
  season: string;
  editionId: string | null;
};

export type LcsMatchdayWindow = {
  windowId: string;
  venueId: string | null;
  venueName: string | null;
  date: string;
  gateOpensAt: string | null;
  gateClosesAt: string | null;
  staffCheckInFrom: string | null;
  staffCheckInUntil: string | null;
  status: string | null;
};

export type LcsMatchday = {
  matchdayId: string;
  competitionId: string;
  phaseId: string | null;
  phaseKind: string | null;
  number: number;
  label: string | null;
  accessPolicy: string | null;
  status: string;
  sourceVersion: number;
  updatedAt: string;
  windows: LcsMatchdayWindow[];
};

export type LcsTeamRef = {
  teamId: string;
  name: string;
  schoolName: string | null;
};

export type LcsMatch = {
  matchId: string;
  competitionId: string;
  matchdayId: string | null;
  matchdayNumber: number | null;
  matchdayLabel: string | null;
  windowId: string | null;
  phaseId: string | null;
  phaseKind: string | null;
  groupId: string | null;
  kickoffAt: string | null;
  venueId: string | null;
  venueName: string | null;
  homeTeam: LcsTeamRef | null;
  awayTeam: LcsTeamRef | null;
  homeScore: number;
  awayScore: number;
  status: "scheduled" | "live" | "finished" | "postponed" | string;
  version: number;
  updatedAt: string;
};

export type LcsLiveSnapshot = {
  matchId: string;
  status: string;
  version: number;
  clockPeriod?: string | null;
  elapsedSeconds?: number | null;
  homeScore: number;
  awayScore: number;
  homePenaltyScore?: number | null;
  awayPenaltyScore?: number | null;
  updatedAt: string;
  events?: Array<{
    eventId: string;
    type: string;
    minute?: number | null;
    teamId?: string | null;
    playerId?: string | null;
    assistPlayerId?: string | null;
    playerOutId?: string | null;
    goalKind?: string | null;
    shootout?: boolean | null;
    deleted?: boolean | null;
    displayLabel?: string | null;
  }>;
  calendar?: LcsMatch | null;
};

export type LcsRosterPlayer = {
  playerId: string;
  teamId: string;
  teamName?: string | null;
  schoolName?: string | null;
  jerseyNumber: number | null;
  position: string | null;
  displayLabel: string;
  fullName: string | null;
  photoUrl: string | null;
  visibility: {
    profileAllowed: boolean;
    statsAllowed: boolean;
    photoAllowed: boolean;
  };
  version: number;
  updatedAt: string;
  competitionId?: string;
};

export type LcsFantasyRosterPlayer = {
  playerId: string;
  teamId: string;
  jerseyNumber: number | null;
  position: string | null;
  version: number;
  updatedAt: string;
};

export type LcsFantasyEvent = {
  eventId: string;
  type: string;
  minute: number | null;
  teamId: string | null;
  playerId: string | null;
  assistPlayerId: string | null;
  playerOutId: string | null;
  goalKind: string | null;
  shootout: boolean;
  deleted: boolean;
};

export type LcsStaffAuthorize = {
  authorized: boolean;
  canReopen?: boolean;
  matchId: string;
  competitionId: string;
};

export type LcsStaffRosterPlayer = {
  playerId: string;
  teamId: string;
  teamName: string;
  jerseyNumber: number | null;
  position: string | null;
  displayName: string;
};

export type LcsLiveCommandKind =
  | "clock.start"
  | "clock.interval"
  | "clock.resume"
  | "clock.extra"
  | "clock.penalties"
  | "clock.finish"
  | "clock.reopen"
  | "event.add"
  | "event.update"
  | "event.delete"
  | "event.undo";

export type LcsLiveCommandResult = {
  ok: boolean;
  duplicate: boolean;
  matchId: string;
  version: number;
};

export type LcsWebhookEnvelope = {
  eventId: string;
  type: string;
  occurredAt?: string;
  sourceVersion?: number;
  competitionId?: string | null;
  editionId?: string | null;
  data?: Record<string, unknown> | null;
};

export const LCS_WEBHOOK_TYPES = [
  "schedule.updated",
  "match.started",
  "match.event",
  "match.status",
  "match.finished",
  "matchday.closed",
  "match.deleted",
  "competition.deleted",
  "competition.unpublished",
  "roster.updated",
  "player.visibility_updated",
  "player.erased",
] as const;

export type LcsWebhookType = (typeof LCS_WEBHOOK_TYPES)[number];
