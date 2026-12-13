import { describe, expect, it } from "vitest";

import {
  GOAL_MINUTE_MAX,
  GOAL_MINUTE_MIN,
  clampGoalMinute,
  defaultGoalMinute,
  isRequiredGoalMinute,
} from "./goal-minute";

describe("defaultGoalMinute", () => {
  const liveSince = "2026-12-12T18:00:00.000Z";
  const start = Date.parse(liveSince);

  it("is 1 at kickoff and during the first 60 seconds", () => {
    expect(defaultGoalMinute(liveSince, start)).toBe(1);
    expect(defaultGoalMinute(liveSince, start + 59_999)).toBe(1);
  });

  it("is floor(elapsed minutes)+1", () => {
    expect(defaultGoalMinute(liveSince, start + 60_000)).toBe(2);
    expect(defaultGoalMinute(liveSince, start + 7 * 60_000 + 12_000)).toBe(8);
  });

  it("clamps to 1..130", () => {
    expect(defaultGoalMinute(liveSince, start - 60_000)).toBe(GOAL_MINUTE_MIN);
    expect(defaultGoalMinute(liveSince, start + 200 * 60_000)).toBe(GOAL_MINUTE_MAX);
    expect(defaultGoalMinute("not-a-date", start)).toBe(GOAL_MINUTE_MIN);
  });
});

describe("goal minute helpers", () => {
  it("rejects 0 and non-integers for the required server field", () => {
    expect(isRequiredGoalMinute(undefined)).toBe(false);
    expect(isRequiredGoalMinute(0)).toBe(false);
    expect(isRequiredGoalMinute(1.5)).toBe(false);
    expect(isRequiredGoalMinute(1)).toBe(true);
    expect(isRequiredGoalMinute(130)).toBe(true);
    expect(isRequiredGoalMinute(131)).toBe(false);
  });

  it("clamps stepper values", () => {
    expect(clampGoalMinute(0)).toBe(1);
    expect(clampGoalMinute(131)).toBe(130);
    expect(clampGoalMinute(44)).toBe(44);
  });
});
