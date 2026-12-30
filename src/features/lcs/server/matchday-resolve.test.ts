import { afterEach, describe, expect, it } from "vitest";

import { getMatchdayRound } from "@/features/fanta/lib/scoring-engine";

const KEY = "LCS_MATCHDAY_GROUPING_ENABLED";
const original = process.env[KEY];

afterEach(() => {
  if (original === undefined) delete process.env[KEY];
  else process.env[KEY] = original;
});

describe("fantasy matchday resolve", () => {
  it("uses YYYYMMDD when grouping is off, even with an external matchday id", async () => {
    delete process.env[KEY];
    const { resolveFantasyRoundForMatch } = await import("./matchday-resolve");
    const startAt = new Date("2026-08-20T15:00:00.000Z");
    await expect(
      resolveFantasyRoundForMatch({ startAt, externalMatchdayId: "md-external-1" }),
    ).resolves.toBe(getMatchdayRound(startAt));
  });

  it("uses YYYYMMDD for the active round when grouping is off", async () => {
    delete process.env[KEY];
    const { resolveActiveFantasyRound } = await import("./matchday-resolve");
    const now = new Date("2026-08-21T10:00:00.000Z");
    await expect(resolveActiveFantasyRound(now)).resolves.toBe(getMatchdayRound(now));
  });
});
