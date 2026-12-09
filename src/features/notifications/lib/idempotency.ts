import { MATCH_START_NOTIFICATION_TYPE } from "../constants";

/** Idempotency key: matchId + type + kickoff minute (UTC ISO). */
export function buildMatchStartIdempotencyKey(matchId: string, startAt: Date): string {
  const kickoff = startAt.toISOString().slice(0, 16);
  return `${matchId}-${MATCH_START_NOTIFICATION_TYPE.toLowerCase().replace("_", "-")}-${kickoff}`;
}

export function buildMatchStartIdempotencyKeyForDevice(
  matchId: string,
  startAt: Date,
  deviceId: string,
): string {
  return `${buildMatchStartIdempotencyKey(matchId, startAt)}:${deviceId}`;
}

export function kickoffDedupeKey(matchId: string, userId: string): string {
  return `kickoff:${matchId}:${userId}`;
}

export function goalEventKey(event: { id: string; eslId: string | null }): string {
  return event.eslId ?? event.id;
}

export function goalDedupeKey(eventKey: string, userId: string): string {
  return `goal:${eventKey}:${userId}`;
}

export function goalIdempotencyKey(eventKey: string, userId: string, deviceId: string): string {
  return `${goalDedupeKey(eventKey, userId)}:${deviceId}`;
}

export function resultDedupeKey(matchId: string, userId: string): string {
  return `result:${matchId}:${userId}`;
}

export function resultIdempotencyKey(matchId: string, userId: string, deviceId: string): string {
  return `${resultDedupeKey(matchId, userId)}:${deviceId}`;
}

export function marketDedupeKey(round: number, userId: string): string {
  return `market:${round}:${userId}`;
}

export function marketIdempotencyKey(round: number, userId: string, deviceId: string): string {
  return `${marketDedupeKey(round, userId)}:${deviceId}`;
}

export function deadlineDedupeKey(matchId: string, userId: string): string {
  return `deadline:${matchId}:${userId}`;
}

export function deadlineIdempotencyKey(matchId: string, userId: string, deviceId: string): string {
  return `${deadlineDedupeKey(matchId, userId)}:${deviceId}`;
}

export function inAppIdempotencyKey(dedupeKey: string): string {
  return `${dedupeKey}:in-app`;
}
