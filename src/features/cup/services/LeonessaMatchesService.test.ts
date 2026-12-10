import { existsSync, readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

function loadEnvFiles() {
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}

loadEnvFiles();

const {
  ESL_FETCH_TIMEOUT_MS,
  LeonessaMatchesService,
  isRetriableEslFetchError,
  resolveEslFetchTimeoutMs,
} = await import("./LeonessaMatchesService");

function timeoutError() {
  return new DOMException("The operation was aborted due to timeout", "TimeoutError");
}

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const productionGetMatches = {
  useFallback: false,
  useFixtureFlag: undefined,
  nodeEnv: "production",
  vercelEnv: "production",
} as const;

describe("resolveEslFetchTimeoutMs", () => {
  it("defaults to 20 seconds", () => {
    expect(ESL_FETCH_TIMEOUT_MS).toBe(20_000);
    expect(resolveEslFetchTimeoutMs(undefined)).toBe(20_000);
    expect(resolveEslFetchTimeoutMs("")).toBe(20_000);
  });

  it("reads a positive env override", () => {
    expect(resolveEslFetchTimeoutMs("15000")).toBe(15_000);
  });

  it("ignores invalid overrides", () => {
    expect(resolveEslFetchTimeoutMs("0")).toBe(20_000);
    expect(resolveEslFetchTimeoutMs("-1")).toBe(20_000);
    expect(resolveEslFetchTimeoutMs("nope")).toBe(20_000);
  });
});

describe("isRetriableEslFetchError", () => {
  it("retries timeout and network failures only", () => {
    expect(isRetriableEslFetchError(timeoutError())).toBe(true);
    expect(isRetriableEslFetchError(new TypeError("fetch failed"))).toBe(true);
    expect(isRetriableEslFetchError(new Error("ESL matches request failed with status 500"))).toBe(
      false,
    );
    expect(isRetriableEslFetchError(new Error("ESL matches response has an unsupported shape"))).toBe(
      false,
    );
  });
});

describe("LeonessaMatchesService ESL fetch retry", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("retries once after a timeout and returns the second response", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(() => Promise.reject(timeoutError()))
      .mockImplementationOnce(() => Promise.resolve(jsonResponse([])));
    vi.stubGlobal("fetch", fetchMock);

    const service = new LeonessaMatchesService("https://example.test/matches");
    await expect(service.getMatches(productionGetMatches)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it("throws after two timeouts", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.reject(timeoutError()));
    vi.stubGlobal("fetch", fetchMock);

    const service = new LeonessaMatchesService("https://example.test/matches");
    await expect(service.getMatches(productionGetMatches)).rejects.toMatchObject({
      name: "TimeoutError",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry HTTP errors", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: "nope" }, 503));
    vi.stubGlobal("fetch", fetchMock);

    const service = new LeonessaMatchesService("https://example.test/matches");
    await expect(service.getMatches(productionGetMatches)).rejects.toThrow(/status 503/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
