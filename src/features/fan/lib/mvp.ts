export type MvpCandidateSnapshot = {
  playerId: string;
  eventPoints: number;
  goals: number;
  jerseyNumber: number | null;
  votes?: number;
};

export function compareMvpWinner(left: MvpCandidateSnapshot, right: MvpCandidateSnapshot): number {
  const leftVotes = left.votes ?? 0;
  const rightVotes = right.votes ?? 0;
  if (rightVotes !== leftVotes) return rightVotes - leftVotes;
  if (right.eventPoints !== left.eventPoints) return right.eventPoints - left.eventPoints;
  if (right.goals !== left.goals) return right.goals - left.goals;
  const leftJersey = left.jerseyNumber ?? Number.POSITIVE_INFINITY;
  const rightJersey = right.jerseyNumber ?? Number.POSITIVE_INFINITY;
  if (leftJersey !== rightJersey) return leftJersey - rightJersey;
  return left.playerId.localeCompare(right.playerId);
}

export function pickMvpWinner(candidates: MvpCandidateSnapshot[]): string | null {
  if (candidates.length === 0) return null;
  return [...candidates].sort(compareMvpWinner)[0]?.playerId ?? null;
}

export const MVP_MIN_CANDIDATES = 2;
export const MVP_WINDOW_MS = 15 * 60 * 1000;
export const MVP_ADMIN_MAX_CANDIDATES = 10;

export type MvpPollDecision = "OPEN" | "AWAITING_ADMIN" | "SKIPPED";

export function mvpPollDecision(input: {
  candidateCount: number;
  finishedAt: Date;
  now: Date;
}): MvpPollDecision {
  const tooOld = input.now.getTime() - input.finishedAt.getTime() > MVP_WINDOW_MS;
  if (tooOld) return "SKIPPED";
  if (input.candidateCount >= MVP_MIN_CANDIDATES) return "OPEN";
  return "AWAITING_ADMIN";
}
