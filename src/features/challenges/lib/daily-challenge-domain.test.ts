import { describe, expect, it } from "vitest";

import { isDailyChallengeSlug, truncateToDailyCap } from "./daily-challenge-domain";

describe("daily challenge domain", () => {
  it("accepts only checkin and prediction slugs", () => {
    expect(isDailyChallengeSlug("checkin")).toBe(true);
    expect(isDailyChallengeSlug("prediction")).toBe(true);
    expect(isDailyChallengeSlug("follow")).toBe(false);
    expect(isDailyChallengeSlug("dailyLogin")).toBe(false);
  });

  it("cuts LP and XP to the daily cap", () => {
    expect(
      truncateToDailyCap({ alreadyLp: 12, alreadyXp: 20, wantLp: 5, wantXp: 10 }),
    ).toEqual({ lp: 3, xp: 5, truncated: true });
    expect(
      truncateToDailyCap({ alreadyLp: 15, alreadyXp: 25, wantLp: 5, wantXp: 10 }),
    ).toEqual({ lp: 0, xp: 0, truncated: true });
    expect(
      truncateToDailyCap({ alreadyLp: 0, alreadyXp: 0, wantLp: 5, wantXp: 10 }),
    ).toEqual({ lp: 5, xp: 10, truncated: false });
  });
});
