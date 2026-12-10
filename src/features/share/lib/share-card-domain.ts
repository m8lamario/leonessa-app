export const SHARE_CARD_KINDS = ["match", "fanta", "level", "week-player", "team-week", "mvp"] as const;
export type ShareCardKind = (typeof SHARE_CARD_KINDS)[number];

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
};

export type ShareCardData =
  | MatchShareCardData
  | FantaShareCardData
  | LevelShareCardData
  | WeekPlayerShareCardData
  | TeamWeekShareCardData
  | MvpShareCardData;

const PLAYER_NAME_KEYS = ["name", "surname", "firstName", "lastName", "playerName", "fullName"];

const MATCH_SHARE_KICKOFF_FORMATTER = new Intl.DateTimeFormat("it-IT", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Rome",
});

export function shareCardContainsPlayerNames(data: ShareCardData): boolean {
  const serialized = JSON.stringify(data);
  return PLAYER_NAME_KEYS.some((key) => new RegExp(`"${key}"\\s*:`, "i").test(serialized));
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
