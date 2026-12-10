import { describe, expect, it } from "vitest";

import { romeWeekBounds, romeWeekKey } from "@/features/challenges/lib/rome-day";

import { goalClipVoteWindow, isWithinGoalClipVoteWindow, pickGoalClipWinner } from "./goal-clip-window";

describe("goal clip vote window", () => {
  it("votes week W during W+1 like FanWeek", () => {
    const weekKey = "2027-W06";
    const { start, end } = romeWeekBounds(weekKey);
    const { opensAt, closesAt } = goalClipVoteWindow(weekKey);
    expect(opensAt.getTime()).toBe(end.getTime());
    expect(romeWeekKey(opensAt)).not.toBe(weekKey);
    const next = romeWeekBounds(romeWeekKey(opensAt));
    expect(closesAt.getTime()).toBe(next.end.getTime());
    expect(isWithinGoalClipVoteWindow(weekKey, start)).toBe(false);
    expect(isWithinGoalClipVoteWindow(weekKey, opensAt)).toBe(true);
    expect(isWithinGoalClipVoteWindow(weekKey, new Date(closesAt.getTime() - 1))).toBe(true);
    expect(isWithinGoalClipVoteWindow(weekKey, closesAt)).toBe(false);
  });

  it("picks the most votes and breaks ties with earlier createdAt", () => {
    const t0 = new Date("2026-12-01T10:00:00.000Z");
    const t1 = new Date("2026-12-01T11:00:00.000Z");
    const winner = pickGoalClipWinner([
      { id: "b", createdAt: t0, votes: 2 },
      { id: "a", createdAt: t1, votes: 3 },
      { id: "c", createdAt: t0, votes: 3 },
    ]);
    expect(winner?.id).toBe("c");
  });
});
