export const SHARE_CARD_KINDS = ["match", "fanta", "level", "week-player", "team-week", "mvp"] as const;
export type ShareCardKind = (typeof SHARE_CARD_KINDS)[number];

export const SHARE_CARD_SPONSOR_KINDS = ["match", "mvp", "week-player"] as const;
export type ShareCardSponsorKind = (typeof SHARE_CARD_SPONSOR_KINDS)[number];

export type ShareCardSponsor = {
  name: string;
  logoUrl: string | null;
  label: string;
};

export type MatchShareStatus = "SCHEDULED" | "LIVE" | "FINISHED" | "CANCELLED";

export type MatchShareCardData = {
  kind: "match";
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  competition: string;
  status: MatchShareStatus;
  startAt: string;
  sponsor?: ShareCardSponsor | null;
};

export type FantaShareCardSlot = {
  role: string;
  points: number;
  isCaptain: boolean;
};

export type FantaShareCardData = {
  kind: "fanta";
  teamName: string;
  totalPoints: number;
  slots: FantaShareCardSlot[];
};

export type LevelShareCardData = {
  kind: "level";
  displayName: string;
  level: number;
  levelName: string;
};

export type WeekPlayerShareCardData = {
  kind: "week-player";
  weekLabel: string;
  initials: string;
  jerseyNumber: number | null;
  schoolShortName: string;
  schoolPrimaryColor: string | null;
  sponsor?: ShareCardSponsor | null;
};

export type TeamWeekShareSlot = {
  initials: string;
  jerseyNumber: number | null;
  schoolShortName: string;
  schoolPrimaryColor: string | null;
  role: string;
};

export type TeamWeekShareCardData = {
  kind: "team-week";
  weekLabel: string;
  players: TeamWeekShareSlot[];
};

export type MvpShareCardData = {
  kind: "mvp";
  homeTeam: string;
  awayTeam: string;
  initials: string;
  jerseyNumber: number | null;
  schoolShortName: string;
  schoolPrimaryColor: string | null;
  sponsor?: ShareCardSponsor | null;
};

export type ShareCardData =
  | MatchShareCardData
  | FantaShareCardData
  | LevelShareCardData
  | WeekPlayerShareCardData
  | TeamWeekShareCardData
  | MvpShareCardData;

const PLAYER_NAME_KEYS = ["name", "surname", "firstName", "lastName", "playerName", "fullName"] as const;
const PLAYER_NAME_KEY_SET = new Set<string>(PLAYER_NAME_KEYS);
const SPONSOR_OBJECT_KEY = "sponsor";

const MATCH_SHARE_KICKOFF_FORMATTER = new Intl.DateTimeFormat("it-IT", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Rome",
});

export function shareCardKindSupportsSponsor(kind: ShareCardKind): kind is ShareCardSponsorKind {
  return (SHARE_CARD_SPONSOR_KINDS as readonly string[]).includes(kind);
}

export function isSponsoredShareCard(
  data: ShareCardData,
): data is MatchShareCardData | MvpShareCardData | WeekPlayerShareCardData {
  return shareCardKindSupportsSponsor(data.kind);
}

/**
 * Partner credit on share cards uses `sponsor.name`. That is not a player name:
 * walk keys and skip the `sponsor` object so the partner label is not a false positive,
 * while still rejecting player-name keys anywhere else.
 */
export function shareCardContainsPlayerNames(data: ShareCardData): boolean {
  return objectHasPlayerNameKeys(data);
}

function objectHasPlayerNameKeys(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    return value.some((item) => objectHasPlayerNameKeys(item));
  }
  for (const [key, nested] of Object.entries(value)) {
    if (key === SPONSOR_OBJECT_KEY) continue;
    if (PLAYER_NAME_KEY_SET.has(key)) return true;
    if (objectHasPlayerNameKeys(nested)) return true;
  }
  return false;
}

export function publicMatchContainsStudentPii(data: MatchShareCardData): boolean {
  const serialized = JSON.stringify(data);
  return ["surname", "email", "className", "playerName"].some((key) =>
    new RegExp(`"${key}"\\s*:`, "i").test(serialized),
  );
}

export function matchShareShowsScore(status: MatchShareStatus): boolean {
  return status === "LIVE" || status === "FINISHED";
}

export function matchShareStatusLabel(status: MatchShareStatus): string {
  if (status === "SCHEDULED") return "In programma";
  if (status === "LIVE") return "In corso";
  if (status === "FINISHED") return "Risultato ufficiale";
  return "Annullata";
}

export function formatMatchShareKickoff(startAt: string): string {
  return MATCH_SHARE_KICKOFF_FORMATTER.format(new Date(startAt)).replaceAll(".", "");
}

export function matchShareScoreText(data: MatchShareCardData): string {
  return `${data.homeScore}–${data.awayScore}`;
}

export function matchShareHeadline(data: MatchShareCardData): string {
  if (matchShareShowsScore(data.status)) {
    return `${data.homeTeam} ${matchShareScoreText(data)} ${data.awayTeam}`;
  }
  return `${data.homeTeam} – ${data.awayTeam}`;
}

export function matchSharePageNote(data: MatchShareCardData): string {
  if (data.status === "SCHEDULED") {
    return `In programma · ${formatMatchShareKickoff(data.startAt)}`;
  }
  return matchShareStatusLabel(data.status);
}

export function matchShareMetaTitle(data: MatchShareCardData): string {
  if (matchShareShowsScore(data.status)) {
    return `${matchShareHeadline(data)} | ${data.competition}`;
  }
  return `${data.homeTeam}–${data.awayTeam} | ${matchShareStatusLabel(data.status)}`;
}

export function matchShareMetaDescription(data: MatchShareCardData): string {
  if (data.status === "SCHEDULED") {
    return `In programma · ${formatMatchShareKickoff(data.startAt)} · ${data.competition}`;
  }
  if (data.status === "LIVE") {
    return `In corso ${matchShareScoreText(data)} · ${data.competition}`;
  }
  if (data.status === "FINISHED") {
    return `Risultato ufficiale ${matchShareScoreText(data)} · ${data.competition}`;
  }
  return `Annullata · ${data.competition}`;
}

export function matchShareOgTitle(data: MatchShareCardData): string {
  if (matchShareShowsScore(data.status)) {
    return matchShareHeadline(data);
  }
  return `${data.homeTeam} – ${data.awayTeam}`;
}
