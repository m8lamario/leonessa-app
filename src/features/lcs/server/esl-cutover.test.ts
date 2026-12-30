import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./sync-service", () => ({
  hasImportedLcsMatchesForRuntimeCup: vi.fn(async () => false),
}));

import { isLcsSportsSyncEnabled } from "@/features/lcs/lib/flags";
import { resolveEslCutover } from "./esl-cutover";
import { hasImportedLcsMatchesForRuntimeCup } from "./sync-service";

const keys = ["LCS_SPORTS_SYNC_ENABLED", "LCS_BASE_URL", "LCS_S2S_HMAC_SECRET"] as const;
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of keys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
});

describe("ESL option B cutover", () => {
  it("uses ESL when the flag is off and no LCS matches exist", async () => {
    delete process.env.LCS_SPORTS_SYNC_ENABLED;
    vi.mocked(hasImportedLcsMatchesForRuntimeCup).mockResolvedValue(false);
    expect(isLcsSportsSyncEnabled()).toBe(false);
    expect(await resolveEslCutover()).toBe("esl");
  });

  it("skips ESL when LCS matches are already imported even if the flag is off", async () => {
    delete process.env.LCS_SPORTS_SYNC_ENABLED;
    vi.mocked(hasImportedLcsMatchesForRuntimeCup).mockResolvedValue(true);
    expect(await resolveEslCutover()).toBe("skip-lcs-present");
  });

  it("uses LCS when the sports sync flag is on", async () => {
    process.env.LCS_SPORTS_SYNC_ENABLED = "true";
    process.env.LCS_BASE_URL = "https://lega.example";
    process.env.LCS_S2S_HMAC_SECRET = "secret";
    expect(await resolveEslCutover()).toBe("lcs");
  });
});
