import { getEventPointsForType } from "@/features/fanta/lib/scoring-engine";

export const WEEKLY_SHORTLIST_SIZE = 5;
export const WEEKLY_SHORTLIST_MIN = 3;

export type WeekEventInput = {
  playerId: string | null;
  type: string;
};

export type WeekPlayerStats = {
  playerId: string;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  eventPoints: number;
  cards: number;
};

export function aggregateWeekPlayerStats(events: WeekEventInput[]): WeekPlayerStats[] {
  const byPlayer = new Map<string, WeekPlayerStats>();
  for (const event of events) {
    if (!event.playerId) continue;
    const current = byPlayer.get(event.playerId) ?? {
      playerId: event.playerId,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      eventPoints: 0,
      cards: 0,
    };
    current.eventPoints += getEventPointsForType(event.type);
    if (event.type === "GOAL") current.goals += 1;
    if (event.type === "ASSIST") current.assists += 1;
    if (event.type === "YELLOW_CARD") current.yellowCards += 1;
    if (event.type === "RED_CARD") current.redCards += 1;
    current.cards = current.yellowCards + current.redCards;
    byPlayer.set(event.playerId, current);
  }
  return [...byPlayer.values()];
}

export function compareWeekShortlist(left: WeekPlayerStats, right: WeekPlayerStats): number {
  if (right.eventPoints !== left.eventPoints) return right.eventPoints - left.eventPoints;
  if (right.goals !== left.goals) return right.goals - left.goals;
  if (left.cards !== right.cards) return left.cards - right.cards;
  return left.playerId.localeCompare(right.playerId);
}

export function buildWeekShortlist(events: WeekEventInput[]): WeekPlayerStats[] {
  return aggregateWeekPlayerStats(events)
    .filter((row) => row.eventPoints > 0)
    .sort(compareWeekShortlist)
    .slice(0, WEEKLY_SHORTLIST_SIZE);
}

export type WeekRoundStatus = "OPEN" | "EMPTY" | "AWAITING_ADMIN";

export function weekShortlistStatus(candidates: WeekPlayerStats[]): "OPEN" | "EMPTY" {
  return candidates.length >= WEEKLY_SHORTLIST_MIN ? "OPEN" : "EMPTY";
}

export function weekRoundStatus(input: {
  qualified: number;
  finishedMatchCount: number;
}): WeekRoundStatus {
  if (input.qualified >= WEEKLY_SHORTLIST_MIN) return "OPEN";
  if (input.finishedMatchCount > 0) return "AWAITING_ADMIN";
  return "EMPTY";
}
