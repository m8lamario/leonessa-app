import { describe, expect, it } from "vitest";
import { DEFAULT_REWARD_CONFIGS } from "./economy-config-service";

describe("DEFAULT_REWARD_CONFIGS", () => {
  it("defines default values for dailyLogin, streak, and referral", () => {
    expect(DEFAULT_REWARD_CONFIGS.dailyLogin.rewardLp).toBe(10);
    expect(DEFAULT_REWARD_CONFIGS["streak.threeDays"].rewardLp).toBe(25);
    expect(DEFAULT_REWARD_CONFIGS["streak.sevenDays"].rewardLp).toBe(75);
    expect(DEFAULT_REWARD_CONFIGS["prediction.correct"].rewardLp).toBe(5);
    expect(DEFAULT_REWARD_CONFIGS["prediction.incorrect"].rewardLp).toBe(5);
    expect(DEFAULT_REWARD_CONFIGS["daily.checkin"].rewardLp).toBe(5);
    expect(DEFAULT_REWARD_CONFIGS["daily.checkin"].rewardXp).toBe(0);
    expect(DEFAULT_REWARD_CONFIGS["daily.checkin"].enabled).toBe(false);
    expect(DEFAULT_REWARD_CONFIGS["daily.prediction"].rewardXp).toBe(10);
    expect(DEFAULT_REWARD_CONFIGS["daily.prediction"].rewardLp).toBe(0);
    expect(DEFAULT_REWARD_CONFIGS["daily.prediction"].enabled).toBe(false);
    expect(DEFAULT_REWARD_CONFIGS.dailyLogin.enabled).toBe(true);
  });

  it("all default configs have non-negative integer XP/LP and keep zero-reward sources disabled", () => {
    for (const [key, cfg] of Object.entries(DEFAULT_REWARD_CONFIGS)) {
      expect(cfg.key).toBe(key);
      expect(cfg.rewardLp).toBeGreaterThanOrEqual(0);
      expect(cfg.rewardXp).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(cfg.rewardLp)).toBe(true);
      expect(Number.isInteger(cfg.rewardXp)).toBe(true);
      if (cfg.rewardLp === 0 && cfg.rewardXp === 0) {
        expect(cfg.enabled).toBe(false);
      }
    }
  });
});
