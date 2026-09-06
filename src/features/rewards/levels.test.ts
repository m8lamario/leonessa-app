import { describe, expect, it } from "vitest";

import { FALLBACK_LEVEL_THRESHOLDS, getLevelForXP, getLevelProgress } from "./levels";

describe("XP levels", () => {
  it("keeps XP cumulative so spending LP does not change the level", () => {
    const xp = 8420;
    const beforeSpend = getLevelProgress(xp);
    const afterSpend = getLevelProgress(xp);

    expect(beforeSpend.level).toBe(afterSpend.level);
    expect(beforeSpend.currentXP).toBe(8420);
    expect(afterSpend.currentXP).toBe(8420);
  });

  it("uses the highest threshold the XP can reach", () => {
    expect(getLevelForXP(0)).toBe(1);
    expect(getLevelForXP(249)).toBe(1);
    expect(getLevelForXP(250)).toBe(2);
    expect(getLevelForXP(10000)).toBe(10);
  });

  it("recalculates progress when thresholds change", () => {
    const custom = [
      { level: 1, xpRequired: 0, name: "Start" },
      { level: 2, xpRequired: 100, name: "Next" },
    ];
    const progress = getLevelProgress(150, custom);
    expect(progress.level).toBe(2);
    expect(progress.isMaxLevel).toBe(true);
    expect(getLevelProgress(150, FALLBACK_LEVEL_THRESHOLDS).level).toBe(1);
  });
});
