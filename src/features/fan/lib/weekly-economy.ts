export const WEEKLY_VOTE_KEY = "weekly.vote" as const;
export const WEEKLY_LP_CAP = 10;
export const FAN_VOTE_RATE_LIMIT = 8;
export const FAN_VOTE_RATE_WINDOW_MS = 60_000;
export const FAN_AUDIT_ENTITIES = [
  "FanWeekVote",
  "MatchMvpVote",
  "MatchSupportVote",
  "GoalClipVote",
  "GoalClip",
] as const;

export function weeklyVoteIdempotencyKey(userId: string, weekKey: string) {
  return `weekly:vote:${userId}:${weekKey}`;
}

export function truncateToWeeklyCap(input: { alreadyLp: number; wantLp: number; lpCap?: number }) {
  const lpCap = input.lpCap ?? WEEKLY_LP_CAP;
  const remainingLp = Math.max(0, lpCap - Math.max(0, input.alreadyLp));
  const lp = Math.min(Math.max(0, input.wantLp), remainingLp);
  return { lp, truncated: lp < input.wantLp };
}
