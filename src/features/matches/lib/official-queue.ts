export const OFFICIAL_QUEUE_PREFIX = "leonessa-official:";

export type QueuedOfficialMutation = {
  clientMutationId: string;
  kind: string;
  /** Must be `OfficialMatchSnapshot.version` (LCS → `lcsVersion`) to avoid duplicate live commands. */
  expectedVersion: number;
  teamSide?: "HOME" | "AWAY";
  playerId?: string | null;
  assistPlayerId?: string | null;
  minute?: number;
  eventId?: string;
};

function keyFor(matchId: string) {
  return `${OFFICIAL_QUEUE_PREFIX}${matchId}`;
}

export function readOfficialQueue(matchId: string): QueuedOfficialMutation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(keyFor(matchId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as QueuedOfficialMutation[]) : [];
  } catch {
    return [];
  }
}

export function writeOfficialQueue(matchId: string, queue: QueuedOfficialMutation[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(keyFor(matchId), JSON.stringify(queue));
}

export function enqueueOfficialMutation(matchId: string, item: QueuedOfficialMutation) {
  const queue = readOfficialQueue(matchId);
  queue.push(item);
  writeOfficialQueue(matchId, queue);
  return queue;
}

export function shiftOfficialQueue(matchId: string) {
  const queue = readOfficialQueue(matchId);
  queue.shift();
  writeOfficialQueue(matchId, queue);
  return queue;
}

export function clearOfficialQueues() {
  if (typeof window === "undefined") return;
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(OFFICIAL_QUEUE_PREFIX)) keys.push(key);
  }
  for (const key of keys) window.localStorage.removeItem(key);
}
