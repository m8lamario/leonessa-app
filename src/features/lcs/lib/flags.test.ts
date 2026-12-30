import { afterEach, describe, expect, it } from "vitest";

const KEYS = [
  "LCS_SPORTS_SYNC_ENABLED",
  "LCS_ROSTER_S2S_ENABLED",
  "LCS_FANTASY_S2S_ENABLED",
  "LCS_STAFF_LIVE_S2S_ENABLED",
  "LCS_LIVE_COMMANDS_ENABLED",
  "LCS_WEBHOOK_ENABLED",
  "LCS_MATCHDAY_GROUPING_ENABLED",
  "LCS_BASE_URL",
  "LCS_S2S_HMAC_SECRET",
  "LCS_WEBHOOK_HMAC_SECRET",
  "LCS_PERSONAL_DATA_TTL_SECONDS",
] as const;

const original = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of KEYS) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
});

async function loadFlags() {
  return import("./flags");
}

describe("LCS flags", () => {
  it("are off when env is missing or not exactly true", async () => {
    for (const key of KEYS) delete process.env[key];
    const flags = await loadFlags();
    expect(flags.isLcsSportsSyncEnabled()).toBe(false);
    expect(flags.isLcsRosterS2SEnabled()).toBe(false);
    expect(flags.isLcsFantasyS2SEnabled()).toBe(false);
    expect(flags.isLcsStaffLiveS2SEnabled()).toBe(false);
    expect(flags.isLcsLiveCommandsEnabled()).toBe(false);
    expect(flags.isLcsWebhookEnabled()).toBe(false);
    expect(flags.isLcsMatchdayGroupingEnabled()).toBe(false);
  });

  it("stay off when true but secrets/url are missing", async () => {
    process.env.LCS_SPORTS_SYNC_ENABLED = "true";
    process.env.LCS_ROSTER_S2S_ENABLED = "true";
    process.env.LCS_WEBHOOK_ENABLED = "true";
    process.env.LCS_SPORTS_SYNC_ENABLED = "TRUE";
    delete process.env.LCS_BASE_URL;
    delete process.env.LCS_S2S_HMAC_SECRET;
    delete process.env.LCS_WEBHOOK_HMAC_SECRET;
    const flags = await loadFlags();
    process.env.LCS_SPORTS_SYNC_ENABLED = "true";
    expect(flags.isLcsSportsSyncEnabled()).toBe(false);
    expect(flags.isLcsWebhookEnabled()).toBe(false);
  });

  it("turn on only with exact true plus required url/secret", async () => {
    process.env.LCS_SPORTS_SYNC_ENABLED = "true";
    process.env.LCS_ROSTER_S2S_ENABLED = "true";
    process.env.LCS_WEBHOOK_ENABLED = "true";
    process.env.LCS_MATCHDAY_GROUPING_ENABLED = "true";
    process.env.LCS_BASE_URL = "https://lega.example";
    process.env.LCS_S2S_HMAC_SECRET = "s2s-secret";
    process.env.LCS_WEBHOOK_HMAC_SECRET = "hook-secret";
    const flags = await loadFlags();
    expect(flags.isLcsSportsSyncEnabled()).toBe(true);
    expect(flags.isLcsRosterS2SEnabled()).toBe(true);
    expect(flags.isLcsWebhookEnabled()).toBe(true);
    expect(flags.isLcsMatchdayGroupingEnabled()).toBe(true);
  });
});
