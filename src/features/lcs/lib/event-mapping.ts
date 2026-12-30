export type LcsFantasyEventType = "goal" | "yellow_card" | "red_card" | "substitution" | "note" | string;
export type LcsGoalKind = "regular" | "penalty" | "own_goal" | string | null;

export type LcsInboundEvent = {
  eventId: string;
  type: LcsFantasyEventType;
  minute?: number | null;
  teamId?: string | null;
  playerId?: string | null;
  assistPlayerId?: string | null;
  playerOutId?: string | null;
  goalKind?: LcsGoalKind;
  shootout?: boolean | null;
  deleted?: boolean | null;
};

export type LocalMappedEvent = {
  externalEventId: string;
  type: "GOAL" | "ASSIST" | "OWN_GOAL" | "YELLOW_CARD" | "RED_CARD";
  minute: number;
  externalPlayerId: string | null;
  relatedExternalPlayerId: string | null;
  parentExternalEventId: string | null;
  externalTeamId: string | null;
};

function clampMinute(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return 1;
  return Math.min(130, Math.max(1, Math.floor(value) || 1));
}

/**
 * Mapping canale Fantasy (e live senza playerId).
 * Ignora deleted e shootout; substitution/note non danno punti.
 */
export function mapLcsEventsToLocal(events: readonly LcsInboundEvent[]): {
  active: LocalMappedEvent[];
  voidedExternalIds: string[];
} {
  const active: LocalMappedEvent[] = [];
  const voidedExternalIds: string[] = [];

  for (const event of events) {
    if (!event.eventId) continue;
    if (event.deleted || event.shootout) {
      voidedExternalIds.push(event.eventId);
      continue;
    }
    const minute = clampMinute(event.minute);
    if (event.type === "substitution" || event.type === "note") {
      continue;
    }
    if (event.type === "goal" && event.goalKind === "own_goal") {
      active.push({
        externalEventId: event.eventId,
        type: "OWN_GOAL",
        minute,
        externalPlayerId: event.playerId ?? null,
        relatedExternalPlayerId: null,
        parentExternalEventId: null,
        externalTeamId: event.teamId ?? null,
      });
      continue;
    }
    if (event.type === "goal") {
      active.push({
        externalEventId: event.eventId,
        type: "GOAL",
        minute,
        externalPlayerId: event.playerId ?? null,
        relatedExternalPlayerId: event.assistPlayerId ?? null,
        parentExternalEventId: null,
        externalTeamId: event.teamId ?? null,
      });
      if (event.assistPlayerId) {
        active.push({
          externalEventId: `${event.eventId}:assist`,
          type: "ASSIST",
          minute,
          externalPlayerId: event.assistPlayerId,
          relatedExternalPlayerId: event.playerId ?? null,
          parentExternalEventId: event.eventId,
          externalTeamId: event.teamId ?? null,
        });
      }
      continue;
    }
    if (event.type === "yellow_card") {
      active.push({
        externalEventId: event.eventId,
        type: "YELLOW_CARD",
        minute,
        externalPlayerId: event.playerId ?? null,
        relatedExternalPlayerId: null,
        parentExternalEventId: null,
        externalTeamId: event.teamId ?? null,
      });
      continue;
    }
    if (event.type === "red_card") {
      active.push({
        externalEventId: event.eventId,
        type: "RED_CARD",
        minute,
        externalPlayerId: event.playerId ?? null,
        relatedExternalPlayerId: null,
        parentExternalEventId: null,
        externalTeamId: event.teamId ?? null,
      });
    }
  }

  return { active, voidedExternalIds };
}

export function unknownExternalPlayerIds(
  events: readonly Pick<LocalMappedEvent, "externalPlayerId" | "relatedExternalPlayerId">[],
  known: { has: (id: string) => boolean },
): string[] {
  const unknown = new Set<string>();
  for (const event of events) {
    for (const id of [event.externalPlayerId, event.relatedExternalPlayerId]) {
      if (id && !known.has(id)) unknown.add(id);
    }
  }
  return [...unknown];
}

export const LCS_FANTASY_ROUND_BASE = 1_000_000;
export const LCS_FANTASY_ROUND_SPAN = 800_000;
/** Exclusive end of the reserved LCS FantasyMatchday.round range (YYYYMMDD is ~20_000_000). */
export const LCS_FANTASY_ROUND_RESERVED_END = LCS_FANTASY_ROUND_BASE + LCS_FANTASY_ROUND_SPAN + 200_000;

export function liveSnapshotToInboundEvents(
  events: ReadonlyArray<{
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
  }> | null | undefined,
): LcsInboundEvent[] {
  return (events ?? []).map((event) => ({
    eventId: event.eventId,
    type: event.type,
    minute: event.minute,
    teamId: event.teamId,
    playerId: event.playerId ?? null,
    assistPlayerId: event.assistPlayerId ?? null,
    playerOutId: event.playerOutId ?? null,
    goalKind: event.goalKind,
    shootout: event.shootout,
    deleted: event.deleted,
  }));
}

export function reservedFantasyRound(externalMatchdayId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < externalMatchdayId.length; i += 1) {
    hash ^= externalMatchdayId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  return LCS_FANTASY_ROUND_BASE + (unsigned % LCS_FANTASY_ROUND_SPAN);
}

export function isReservedLcsFantasyRound(round: number): boolean {
  return round >= LCS_FANTASY_ROUND_BASE && round < LCS_FANTASY_ROUND_RESERVED_END;
}
