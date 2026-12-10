import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

import { isAuthorizedCronRequest } from "@/lib/cron-auth";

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

const { GET, maxDuration } = await import("./route");

const originalSecret = process.env.CRON_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = originalSecret;
});

describe("GET /api/cron/fan-tick route config", () => {
  it("allows 60s on Vercel Pro so ESL TTFB can complete", () => {
    expect(maxDuration).toBe(60);
  });
});

describe("GET /api/cron/fan-tick auth", () => {
  it("returns 401 when CRON_SECRET is missing", async () => {
    delete process.env.CRON_SECRET;
    const response = await GET(new Request("http://127.0.0.1/api/cron/fan-tick"));
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("returns 401 when the bearer token is wrong", async () => {
    process.env.CRON_SECRET = "expected-secret";
    const response = await GET(
      new Request("http://127.0.0.1/api/cron/fan-tick", {
        headers: { Authorization: "Bearer other-secret" },
      }),
    );
    expect(response.status).toBe(401);
  });

  it("rejects missing and mismatched secrets in constant-time compare", () => {
    expect(isAuthorizedCronRequest(new Request("http://127.0.0.1/cron"))).toBe(false);
    expect(
      isAuthorizedCronRequest(
        new Request("http://127.0.0.1/cron", { headers: { Authorization: "Bearer x" } }),
        "y",
      ),
    ).toBe(false);
    expect(
      isAuthorizedCronRequest(
        new Request("http://127.0.0.1/cron", { headers: { Authorization: "Bearer y" } }),
        "y",
      ),
    ).toBe(true);
  });
});
