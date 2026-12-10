import { existsSync, readFileSync } from "node:fs";

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("@/features/fanta/server", () => ({
  syncFantasyScoring: vi.fn(async () => ({
    matchesRetrieved: 0,
    matchesProcessed: 0,
    eventsProcessed: 0,
    pointsAssigned: 0,
    durationMs: 1,
  })),
}));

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

const {
  FAN_TICK_LEASE_NAME,
  FANTA_SYNC_INTERVAL_MS,
  FANTA_SYNC_LEASE_NAME,
  maybeRunPeriodicFantaSync,
  releaseFanTickLease,
  tryAcquireFanTickLease,
  tryAcquireFantaSyncLease,
} = await import("./fan-tick");
const { syncFantasyScoring } = await import("@/features/fanta/server");
const mockedFantaSync = vi.mocked(syncFantasyScoring);

afterAll(async () => {
  await prisma.$disconnect();
});

describe.skipIf(!ready)("fan tick row lease (postgres)", () => {
  afterEach(async () => {
    await prisma.cronLease.deleteMany({ where: { name: FAN_TICK_LEASE_NAME } });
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

describe.skipIf(!ready)("periodic fanta sync lease (postgres)", () => {
  const t0 = new Date("2026-03-01T12:00:00.000Z");

  beforeEach(() => {
    mockedFantaSync.mockReset();
    mockedFantaSync.mockResolvedValue({
      matchesRetrieved: 0,
      matchesProcessed: 0,
      eventsProcessed: 0,
      pointsAssigned: 0,
      durationMs: 1,
    });
  });

  afterEach(async () => {
    await prisma.cronLease.deleteMany({ where: { name: FANTA_SYNC_LEASE_NAME } });
  });

  it("runs fanta sync on the first tick and stores the next-allowed timestamp", async () => {
    await expect(maybeRunPeriodicFantaSync(t0)).resolves.toEqual({ ran: true });
    expect(mockedFantaSync).toHaveBeenCalledOnce();

    const row = await prisma.cronLease.findUnique({ where: { name: FANTA_SYNC_LEASE_NAME } });
    expect(row?.lockedUntil.getTime()).toBe(t0.getTime() + FANTA_SYNC_INTERVAL_MS);
  });

  it("does not run fanta sync 5 minutes later", async () => {
    await expect(maybeRunPeriodicFantaSync(t0)).resolves.toEqual({ ran: true });
    mockedFantaSync.mockClear();

    await expect(
      maybeRunPeriodicFantaSync(new Date(t0.getTime() + 5 * 60 * 1000)),
    ).resolves.toEqual({ ran: false });
    expect(mockedFantaSync).not.toHaveBeenCalled();
  });

  it("runs fanta sync again after 31 minutes", async () => {
    await expect(maybeRunPeriodicFantaSync(t0)).resolves.toEqual({ ran: true });
    mockedFantaSync.mockClear();

    const later = new Date(t0.getTime() + 31 * 60 * 1000);
    await expect(maybeRunPeriodicFantaSync(later)).resolves.toEqual({ ran: true });
    expect(mockedFantaSync).toHaveBeenCalledOnce();

    const row = await prisma.cronLease.findUnique({ where: { name: FANTA_SYNC_LEASE_NAME } });
    expect(row?.lockedUntil.getTime()).toBe(later.getTime() + FANTA_SYNC_INTERVAL_MS);
  });

  it("lets only one of two concurrent acquisitions succeed", async () => {
    const [first, second] = await Promise.all([
      tryAcquireFantaSyncLease(t0, "holder-a"),
      tryAcquireFantaSyncLease(t0, "holder-b"),
    ]);

    expect([first, second].filter(Boolean)).toHaveLength(1);

    const row = await prisma.cronLease.findUnique({ where: { name: FANTA_SYNC_LEASE_NAME } });
    expect(row?.holder === "holder-a" || row?.holder === "holder-b").toBe(true);
  });

  it("records the timestamp and continues when scoring sync fails", async () => {
    mockedFantaSync.mockRejectedValueOnce(new Error("ESL unavailable"));

    await expect(maybeRunPeriodicFantaSync(t0)).resolves.toEqual({ ran: true });

    const row = await prisma.cronLease.findUnique({ where: { name: FANTA_SYNC_LEASE_NAME } });
    expect(row?.lockedUntil.getTime()).toBe(t0.getTime() + FANTA_SYNC_INTERVAL_MS);
    await expect(
      maybeRunPeriodicFantaSync(new Date(t0.getTime() + 5 * 60 * 1000)),
    ).resolves.toEqual({ ran: false });
  });
});
