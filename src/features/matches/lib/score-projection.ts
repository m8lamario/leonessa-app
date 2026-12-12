import type { MatchEventSource, MatchEventType, MatchManagedBy, MatchSide } from "@prisma/client";

export type ProjectableEvent = {
  type: MatchEventType | string;
  teamSide: MatchSide | string | null;
  source: MatchEventSource | string;
  voidedAt: Date | string | null;
};

export function projectOfficialScore(
  events: readonly ProjectableEvent[],
  managedBy: MatchManagedBy | string,
): { homeScore: number; awayScore: number } {
  let homeScore = 0;
  let awayScore = 0;
  for (const event of events) {
    if (event.voidedAt) continue;
    if (managedBy === "STAFF" && event.source === "ESL") continue;
    if (event.type === "GOAL") {
      if (event.teamSide === "HOME") homeScore += 1;
      else if (event.teamSide === "AWAY") awayScore += 1;
    } else if (event.type === "OWN_GOAL") {
      if (event.teamSide === "HOME") awayScore += 1;
      else if (event.teamSide === "AWAY") homeScore += 1;
    }
  }
  return { homeScore, awayScore };
}
