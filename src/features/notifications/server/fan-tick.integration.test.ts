import { existsSync, readFileSync } from "node:fs";

import { afterAll, afterEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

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

function isAllowedIsolationDatabaseUrl(databaseUrl: string | undefined): boolean {
  if (!databaseUrl) return false;
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    if (host !== "localhost" && host !== "127.0.0.1") return false;
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, "").split("/")[0] ?? "");
    return Boolean(process.env.CI) || dbName.toLowerCase().includes("test");
  } catch {
    return false;
  }
}

const ready = isAllowedIsolationDatabaseUrl(process.env.DATABASE_URL);
const prisma = new PrismaClient();

const { FAN_TICK_LEASE_NAME, releaseFanTickLease, tryAcquireFanTickLease } = await import("./fan-tick");

describe.skipIf(!ready)("fan tick row lease (postgres)", () => {
  afterEach(async () => {
    await prisma.cronLease.deleteMany({ where: { name: FAN_TICK_LEASE_NAME } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("lets only one of two concurrent acquisitions succeed", async () => {
    const [first, second] = await Promise.all([
      tryAcquireFanTickLease("holder-a"),
      tryAcquireFanTickLease("holder-b"),
    ]);

    expect([first, second].filter(Boolean)).toHaveLength(1);

    const row = await prisma.cronLease.findUnique({ where: { name: FAN_TICK_LEASE_NAME } });
    expect(row?.holder === "holder-a" || row?.holder === "holder-b").toBe(true);
  });

  it("allows re-acquisition after release", async () => {
    expect(await tryAcquireFanTickLease("holder-1")).toBe(true);
    expect(await tryAcquireFanTickLease("holder-2")).toBe(false);

    await releaseFanTickLease("holder-1");
    expect(await tryAcquireFanTickLease("holder-2")).toBe(true);
  });

  it("allows re-acquisition of an expired lease", async () => {
    expect(await tryAcquireFanTickLease("expired-holder")).toBe(true);

    await prisma.cronLease.update({
      where: { name: FAN_TICK_LEASE_NAME },
      data: { lockedUntil: new Date(Date.now() - 1_000) },
    });

    expect(await tryAcquireFanTickLease("fresh-holder")).toBe(true);
    const row = await prisma.cronLease.findUnique({ where: { name: FAN_TICK_LEASE_NAME } });
    expect(row?.holder).toBe("fresh-holder");
  });
});
