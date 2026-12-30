import { afterEach, describe, expect, it, vi } from "vitest";

const keys = [
  "LCS_SPORTS_SYNC_ENABLED",
  "LCS_LIVE_COMMANDS_ENABLED",
  "LCS_STAFF_LIVE_S2S_ENABLED",
  "LCS_BASE_URL",
  "LCS_S2S_HMAC_SECRET",
] as const;
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of keys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
  vi.unstubAllGlobals();
});

describe("LCS S2S client", () => {
  it("does not fetch when sports sync is off", async () => {
    delete process.env.LCS_SPORTS_SYNC_ENABLED;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { lcsListCompetitions } = await import("./s2s-client");
    const { LcsS2SError } = await import("./s2s-errors");
    await expect(lcsListCompetitions()).rejects.toBeInstanceOf(LcsS2SError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends idempotency-key = clientMutationId on POST /api/v1/live/commands", async () => {
    process.env.LCS_LIVE_COMMANDS_ENABLED = "true";
    process.env.LCS_BASE_URL = "https://lega.example";
    process.env.LCS_S2S_HMAC_SECRET = "s2s-secret";
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ ok: true, duplicate: false, matchId: "m1", version: 2 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { lcsPostLiveCommand } = await import("./s2s-client");
    await lcsPostLiveCommand({
      clientMutationId: "mutation-live-01",
      matchId: "m1",
      expectedVersion: 1,
      kind: "clock.start",
      leonessaStaffId: "staff-1",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/api/v1/live/commands");
    expect(new Headers(init?.headers).get("idempotency-key")).toBe("mutation-live-01");
  });

  it("does not require idempotency-key on staff authorize (readOnly)", async () => {
    process.env.LCS_STAFF_LIVE_S2S_ENABLED = "true";
    process.env.LCS_BASE_URL = "https://lega.example";
    process.env.LCS_S2S_HMAC_SECRET = "s2s-secret";
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ authorized: true, matchId: "m1", competitionId: "c1" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { lcsStaffAuthorize } = await import("./s2s-client");
    await lcsStaffAuthorize("m1", "staff-1");
    const [, init] = fetchMock.mock.calls[0];
    expect(new Headers(init?.headers).get("idempotency-key")).toBeNull();
  });
});
