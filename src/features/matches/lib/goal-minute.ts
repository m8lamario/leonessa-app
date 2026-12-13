export const GOAL_MINUTE_MIN = 1;
export const GOAL_MINUTE_MAX = 130;

/** Football minute: first minute is 1' until 60s have elapsed. Capped at 130. */
export function defaultGoalMinute(liveSinceIso: string, nowMs = Date.now()): number {
  const started = Date.parse(liveSinceIso);
  if (!Number.isFinite(started)) return GOAL_MINUTE_MIN;
  const elapsedMinutes = Math.floor((nowMs - started) / 60_000);
  return clampGoalMinute(elapsedMinutes + 1);
}

export function clampGoalMinute(value: number): number {
  if (!Number.isInteger(value) && !Number.isFinite(value)) return GOAL_MINUTE_MIN;
  const whole = Math.trunc(value);
  if (!Number.isFinite(whole)) return GOAL_MINUTE_MIN;
  return Math.min(GOAL_MINUTE_MAX, Math.max(GOAL_MINUTE_MIN, whole));
}

export function isRequiredGoalMinute(value: number | undefined): value is number {
  if (value === undefined || !Number.isInteger(value)) return false;
  return value >= GOAL_MINUTE_MIN && value <= GOAL_MINUTE_MAX;
}
