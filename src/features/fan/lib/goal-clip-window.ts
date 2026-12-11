import { romeWeekBounds, romeWeekKey } from "@/features/challenges/lib/rome-day";

/**
 * Clips of week W are voted during W+1, same calendar as FanWeek
 * (`opensAt` = end of W, `closesAt` = end of W+1, Europe/Rome).
 */
export function goalClipVoteWindow(weekKey: string): { opensAt: Date; closesAt: Date } {
  const { end: opensAt } = romeWeekBounds(weekKey);
  const { end: closesAt } = romeWeekBounds(romeWeekKey(opensAt));
  return { opensAt, closesAt };
}

export function isWithinGoalClipVoteWindow(weekKey: string, now: Date): boolean {
  const { opensAt, closesAt } = goalClipVoteWindow(weekKey);
  return now >= opensAt && now < closesAt;
}

export function pickGoalClipWinner<T extends { id: string; createdAt: Date; votes: number }>(
  clips: T[],
): T | null {
  if (clips.length === 0) return null;
  return [...clips].sort((left, right) => {
    if (right.votes !== left.votes) return right.votes - left.votes;
    const created = left.createdAt.getTime() - right.createdAt.getTime();
    if (created !== 0) return created;
    return left.id.localeCompare(right.id);
  })[0]!;
}
