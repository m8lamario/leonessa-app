import type { OfficialEventRow } from "./official-types";

export type SnapshotEventInput = {
  id: string;
  type: string;
  minute: number;
  teamSide: "HOME" | "AWAY" | null;
  source: string;
  voidedAt: Date | string | null;
  playerId: string | null;
  parentEventId?: string | null;
  playerName: string | null;
};

function isoOrNull(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

/**
 * Console list: hide ASSIST rows (readers still see them in DB) and attach
 * the live child assist name onto the parent GOAL.
 */
export function buildOfficialEventRows(events: readonly SnapshotEventInput[]): OfficialEventRow[] {
  const assistsByParent = new Map<string, { playerId: string | null; playerName: string | null }>();
  for (const event of events) {
    if (event.type !== "ASSIST" || event.voidedAt) continue;
    if (!event.parentEventId) continue;
    assistsByParent.set(event.parentEventId, {
      playerId: event.playerId,
      playerName: event.playerName,
    });
  }
  return events
    .filter((event) => event.type !== "ASSIST" && !event.voidedAt)
    .map((event) => {
      const assist = event.type === "GOAL" ? assistsByParent.get(event.id) : undefined;
      const assistName = assist?.playerName ?? null;
      return {
        id: event.id,
        type: event.type,
        minute: event.minute,
        teamSide: event.teamSide,
        source: event.source,
        voidedAt: isoOrNull(event.voidedAt),
        playerId: event.playerId,
        playerName: event.playerName,
        assistPlayerId: assist?.playerId ?? null,
        assistName,
        assist: assistName,
      };
    });
}
