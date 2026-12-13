import type { ScorableMatch } from "./scoring-engine";

export type ScorableMatchInput = {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  managedBy?: string | null;
  events: Array<{
    playerId: string | null;
    type: string;
    source?: string | null;
    voidedAt?: Date | string | null;
  }>;
};

export function toScorableMatch(match: ScorableMatchInput): ScorableMatch {
  const events = match.events.filter((event) => {
    if (event.voidedAt) return false;
    if (match.managedBy === "STAFF" && event.source === "ESL") return false;
    return true;
  });
  return {
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    events: events.map((event) => ({
      playerId: event.playerId,
      type: event.type,
    })),
  };
}
