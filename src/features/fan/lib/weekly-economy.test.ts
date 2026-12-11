import { describe, expect, it } from "vitest";

import { truncateToWeeklyCap, WEEKLY_LP_CAP, weeklyVoteIdempotencyKey } from "./weekly-economy";

describe("weekly economy", () => {
  it("caps weekly LP independently of daily", () => {
    expect(WEEKLY_LP_CAP).toBe(10);
    expect(truncateToWeeklyCap({ alreadyLp: 9, wantLp: 2 })).toEqual({ lp: 1, truncated: true });
    expect(truncateToWeeklyCap({ alreadyLp: 0, wantLp: 2 })).toEqual({ lp: 2, truncated: false });
    expect(weeklyVoteIdempotencyKey("u1", "2027-W12")).toBe("weekly:vote:u1:2027-W12");
  });
});
