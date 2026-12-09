export const SHARE_CARD_KINDS = ["match", "fanta", "level"] as const;
export type ShareCardKind = (typeof SHARE_CARD_KINDS)[number];

export type MatchShareCardData = {
  kind: "match";
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  competition: string;
  status: "SCHEDULED" | "LIVE" | "FINISHED" | "CANCELLED";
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

export type ShareCardData = MatchShareCardData | FantaShareCardData | LevelShareCardData;

const PLAYER_NAME_KEYS = ["name", "surname", "firstName", "lastName", "playerName", "fullName"];

export function shareCardContainsPlayerNames(data: ShareCardData): boolean {
  if (data.kind !== "fanta") return false;
  const serialized = JSON.stringify(data);
  return PLAYER_NAME_KEYS.some((key) => new RegExp(`"${key}"\\s*:`, "i").test(serialized));
}

export function publicMatchContainsStudentPii(data: MatchShareCardData): boolean {
  const serialized = JSON.stringify(data);
  return ["surname", "email", "className", "playerName"].some((key) =>
    new RegExp(`"${key}"\\s*:`, "i").test(serialized),
  );
}
