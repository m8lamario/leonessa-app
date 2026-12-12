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

vi.mock("@/features/cup/server", () => ({
  syncLeonessaCup: vi.fn(async () => ({
    competitionId: "cup",
    matchesRetrieved: 0,
    teamsUpdated: 0,
    matchesUpdated: 0,
    rankingProcessed: 0,
  })),
}));

vi.mock("@/features/predictions/server", () => ({
  lockPredictionsAtKickoff: vi.fn(async () => ({ locked: 0 })),
  settleDuePredictions: vi.fn(async () => ({ matches: 0, settled: 0 })),
}));

vi.mock("@/features/matches/server/ranking-after-grace", () => ({
  processRuntimeCupRankingAfterStaffGrace: vi.fn(async () => ({ processed: 0 })),
  processFinishedMatchesAfterStaffGrace: vi.fn(async () => ({ processed: 0 })),
  syncLeonessaCupRespectingStaffGrace: vi.fn(async () => ({
    competitionId: "cup",
    matchesRetrieved: 0,
    teamsUpdated: 0,
    matchesUpdated: 0,
    rankingProcessed: 0,
  })),
}));

vi.mock("@/features/fan/server", () => ({
  stampFinishedMatches: vi.fn(async () => ({ stamped: 0 })),
  closeDueMvpPolls: vi.fn(async () => ({ closed: 0, skippedAwaiting: 0 })),
  openMvpPolls: vi.fn(async () => ({ opened: 0, skipped: 0, awaiting: 0 })),
  ensureWeeklyFanRound: vi.fn(async () => ({ ran: false, closed: 0, created: false, weekKey: null })),
  closeDueGoalClipRounds: vi.fn(async () => ({ closed: 0, destroyed: 0 })),
}));

vi.mock("./kickoff-dispatcher", () => ({
  dispatchDueMatchStartNotifications: vi.fn(async () => ({
    processed: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    dryRun: 0,
  })),
}));

vi.mock("./fan-producers", () => ({
  dispatchGoalNotifications: vi.fn(async () => ({ processed: 0 })),
  dispatchResultNotifications: vi.fn(async () => ({ processed: 0 })),
  dispatchMarketReminders: vi.fn(async () => ({ processed: 0 })),
  dispatchPredictionDeadlines: vi.fn(async () => ({ processed: 0 })),
  flushFanDeliveries: vi.fn(async () => ({
    processed: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    dryRun: 0,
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
  runFanTick,
  tryAcquireFanTickLease,
  tryAcquireFantaSyncLease,
} = await import("./fan-tick");
const { syncFantasyScoring } = await import("@/features/fanta/server");
const { syncLeonessaCupRespectingStaffGrace } = await import(
  "@/features/matches/server/ranking-after-grace"
);
const { lockPredictionsAtKickoff, settleDuePredictions } = await import(
  "@/features/predictions/server"
);
const { processRuntimeCupRankingAfterStaffGrace } = await import(
  "@/features/matches/server/ranking-after-grace"
);
const { dispatchDueMatchStartNotifications } = await import("./kickoff-dispatcher");
const { closeDueGoalClipRounds, closeDueMvpPolls, ensureWeeklyFanRound, openMvpPolls, stampFinishedMatches } = await import(
  "@/features/fan/server"
);
const {
  dispatchGoalNotifications,
  dispatchMarketReminders,
  dispatchPredictionDeadlines,
  dispatchResultNotifications,
  flushFanDeliveries,
} = await import("./fan-producers");
const mockedFantaSync = vi.mocked(syncFantasyScoring);
const mockedCupSync = vi.mocked(syncLeonessaCupRespectingStaffGrace);
const mockedKickoff = vi.mocked(dispatchDueMatchStartNotifications);
const mockedGoals = vi.mocked(dispatchGoalNotifications);
const mockedResults = vi.mocked(dispatchResultNotifications);
const mockedMarket = vi.mocked(dispatchMarketReminders);
const mockedDeadlines = vi.mocked(dispatchPredictionDeadlines);
const mockedLock = vi.mocked(lockPredictionsAtKickoff);
const mockedSettle = vi.mocked(settleDuePredictions);
const mockedRanking = vi.mocked(processRuntimeCupRankingAfterStaffGrace);
const mockedDeliveries = vi.mocked(flushFanDeliveries);
const mockedFinished = vi.mocked(stampFinishedMatches);
const mockedMvpClose = vi.mocked(closeDueMvpPolls);
const mockedMvpOpen = vi.mocked(openMvpPolls);
const mockedWeekly = vi.mocked(ensureWeeklyFanRound);
const mockedGoalClips = vi.mocked(closeDueGoalClipRounds);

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
    await expect(maybeRunPeriodicFantaSync(t0)).resolves.toEqual({ ran: true, ok: true });
    expect(mockedFantaSync).toHaveBeenCalledOnce();

    const row = await prisma.cronLease.findUnique({ where: { name: FANTA_SYNC_LEASE_NAME } });
    expect(row?.lockedUntil.getTime()).toBe(t0.getTime() + FANTA_SYNC_INTERVAL_MS);
  });

  it("does not run fanta sync 5 minutes later", async () => {
    await expect(maybeRunPeriodicFantaSync(t0)).resolves.toEqual({ ran: true, ok: true });
    mockedFantaSync.mockClear();

    await expect(
      maybeRunPeriodicFantaSync(new Date(t0.getTime() + 5 * 60 * 1000)),
    ).resolves.toEqual({ ran: false, ok: true });
    expect(mockedFantaSync).not.toHaveBeenCalled();
  });

  it("runs fanta sync again after 31 minutes", async () => {
    await expect(maybeRunPeriodicFantaSync(t0)).resolves.toEqual({ ran: true, ok: true });
    mockedFantaSync.mockClear();

    const later = new Date(t0.getTime() + 31 * 60 * 1000);
    await expect(maybeRunPeriodicFantaSync(later)).resolves.toEqual({ ran: true, ok: true });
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

  it("records the timestamp and reports ok:false when scoring sync fails", async () => {
    mockedFantaSync.mockRejectedValueOnce(new Error("ESL unavailable"));

    await expect(maybeRunPeriodicFantaSync(t0)).resolves.toEqual({ ran: true, ok: false });

    const row = await prisma.cronLease.findUnique({ where: { name: FANTA_SYNC_LEASE_NAME } });
    expect(row?.lockedUntil.getTime()).toBe(t0.getTime() + FANTA_SYNC_INTERVAL_MS);
    await expect(
      maybeRunPeriodicFantaSync(new Date(t0.getTime() + 5 * 60 * 1000)),
    ).resolves.toEqual({ ran: false, ok: true });
  });
});

describe.skipIf(!ready)("fan tick order (postgres)", () => {
  const t0 = new Date("2026-03-01T12:00:00.000Z");

  beforeEach(() => {
    mockedFantaSync.mockReset();
    mockedCupSync.mockReset();
    mockedKickoff.mockReset();
    mockedGoals.mockReset();
    mockedResults.mockReset();
    mockedMarket.mockReset();
    mockedDeadlines.mockReset();
    mockedLock.mockReset();
    mockedSettle.mockReset();
    mockedDeliveries.mockReset();
    mockedFinished.mockReset();
    mockedMvpClose.mockReset();
    mockedMvpOpen.mockReset();
    mockedWeekly.mockReset();
    mockedGoalClips.mockReset();
    mockedFantaSync.mockResolvedValue({
      matchesRetrieved: 0,
      matchesProcessed: 0,
      eventsProcessed: 0,
      pointsAssigned: 0,
      durationMs: 1,
    });
  });

  afterEach(async () => {
    await prisma.cronLease.deleteMany({
      where: { name: { in: [FAN_TICK_LEASE_NAME, FANTA_SYNC_LEASE_NAME] } },
    });
  });

  it("runs non-ESL work before the fanta/ESL sync", async () => {
    const calls: string[] = [];
    const track =
      (name: string) =>
      async () => {
        calls.push(name);
        return { processed: 0 };
      };

    mockedKickoff.mockImplementation(async () => {
      calls.push("kickoff");
      return { processed: 0, sent: 0, failed: 0, skipped: 0, dryRun: 0 };
    });
    mockedGoals.mockImplementation(track("goals"));
    mockedResults.mockImplementation(track("results"));
    mockedMarket.mockImplementation(track("market"));
    mockedDeadlines.mockImplementation(track("deadlines"));
    mockedLock.mockImplementation(async () => {
      calls.push("locked");
      return { locked: 0 };
    });
    mockedSettle.mockImplementation(async () => {
      calls.push("settled");
      return { matches: 0, settled: 0 };
    });
    mockedRanking.mockImplementation(async () => {
      calls.push("ranking");
      return { processed: 0 };
    });
    mockedDeliveries.mockImplementation(async () => {
      calls.push("deliveries");
      return { processed: 0, sent: 0, failed: 0, skipped: 0, dryRun: 0 };
    });
    mockedFinished.mockImplementation(async () => {
      calls.push("finished");
      return { stamped: 0 };
    });
    mockedMvpClose.mockImplementation(async () => {
      calls.push("mvpClose");
      return { closed: 0, skippedAwaiting: 0 };
    });
    mockedMvpOpen.mockImplementation(async () => {
      calls.push("mvpOpen");
      return { opened: 0, skipped: 0, awaiting: 0 };
    });
    mockedWeekly.mockImplementation(async () => {
      calls.push("weekly");
      return { ran: false, closed: 0, created: false, weekKey: null };
    });
    mockedGoalClips.mockImplementation(async () => {
      calls.push("goalClips");
      return { closed: 0, destroyed: 0 };
    });
    mockedFantaSync.mockImplementation(async () => {
      calls.push("fantaSync");
      return {
        matchesRetrieved: 0,
        matchesProcessed: 0,
        eventsProcessed: 0,
        pointsAssigned: 0,
        durationMs: 1,
      };
    });
    mockedCupSync.mockImplementation(async () => {
      calls.push("cupSync");
      return {
        competitionId: "cup",
        matchesRetrieved: 0,
        teamsUpdated: 0,
        matchesUpdated: 0,
        rankingProcessed: 0,
      };
    });

    const result = await runFanTick(t0);

    expect(result.leased).toBe(true);
    expect(result.fantaSync).toEqual({ ran: true, ok: true });
    expect(calls.at(-1)).toBe("fantaSync");
    expect(calls.slice(0, -1)).toEqual([
      "kickoff",
      "goals",
      "results",
      "market",
      "deadlines",
      "locked",
      "settled",
      "ranking",
      "deliveries",
      "finished",
      "mvpClose",
      "mvpOpen",
      "weekly",
      "goalClips",
    ]);
    expect(mockedCupSync).not.toHaveBeenCalled();
  });

  it("logs fantaSync ok:false when periodic scoring sync fails", async () => {
    mockedFantaSync.mockRejectedValueOnce(new Error("ESL unavailable"));

    const result = await runFanTick(t0);

    expect(result.fantaSync).toEqual({ ran: true, ok: false });
    expect(mockedKickoff).toHaveBeenCalled();
    expect(mockedDeliveries).toHaveBeenCalled();
  });
});
