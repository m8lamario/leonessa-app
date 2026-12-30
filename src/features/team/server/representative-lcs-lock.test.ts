import { afterEach, describe, expect, it } from "vitest";

import { isRepresentativeRosterLocked } from "./roster-service";

afterEach(() => {
  delete process.env.LCS_ROSTER_S2S_ENABLED;
  delete process.env.LCS_BASE_URL;
  delete process.env.LCS_S2S_HMAC_SECRET;
});

describe("representative roster lock", () => {
  it("stays writable when the roster flag is off", () => {
    delete process.env.LCS_ROSTER_S2S_ENABLED;
    expect(isRepresentativeRosterLocked({ externalTeamId: "team-1" })).toBe(false);
  });

  it("locks add/remove when the roster flag is on and the team is mapped", () => {
    process.env.LCS_ROSTER_S2S_ENABLED = "true";
    process.env.LCS_BASE_URL = "https://lega.example";
    process.env.LCS_S2S_HMAC_SECRET = "secret";
    expect(isRepresentativeRosterLocked({ externalTeamId: "team-1" })).toBe(true);
    expect(isRepresentativeRosterLocked({ externalTeamId: null })).toBe(false);
  });
});
