import "server-only";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { syncLeonessaCup } from "@/features/cup/server";
import { settleDuePredictions } from "@/features/predictions/server";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

import {
  dispatchGoalNotifications,
  dispatchMarketReminders,
  dispatchPredictionDeadlines,
  dispatchResultNotifications,
  flushFanDeliveries,
} from "./fan-producers";
import { dispatchDueMatchStartNotifications } from "./kickoff-dispatcher";

const LEONESSA_CUP_SLUG = slugForLeonessaCupEdition("runtime");
const FAN_TICK_LOCK_KEY = 37_003_701;
const LIVE_SYNC_WINDOW_MS = 20 * 60 * 1000;
const DEVICE_PURGE_AFTER_MS = 90 * 24 * 60 * 60 * 1000;

async function tryAcquireFanTickLock() {
  const rows = await prisma.$queryRaw<Array<{ locked: boolean }>>`
    SELECT pg_try_advisory_lock(${FAN_TICK_LOCK_KEY}) AS locked
  `;
  return Boolean(rows[0]?.locked);
}

async function releaseFanTickLock() {
  await prisma.$queryRaw`SELECT pg_advisory_unlock(${FAN_TICK_LOCK_KEY})`;
}

export async function hasLiveSyncWindow(now = new Date()) {
  const windowEnd = new Date(now.getTime() + LIVE_SYNC_WINDOW_MS);
  const match = await prisma.match.findFirst({
    where: {
      deletedAt: null,
      competition: { slug: LEONESSA_CUP_SLUG, deletedAt: null },
      OR: [
        { status: "LIVE" },
        { startAt: { gte: now, lte: windowEnd } },
      ],
    },
    select: { id: true },
  });
  return Boolean(match);
}

export async function purgeRevokedPushDevices(now = new Date()) {
  const cutoff = new Date(now.getTime() - DEVICE_PURGE_AFTER_MS);
  const result = await prisma.pushDevice.deleteMany({
    where: { revokedAt: { lte: cutoff } },
  });
  return { deleted: result.count };
}

export async function runFanTick(now = new Date()) {
  const leased = await tryAcquireFanTickLock();
  if (!leased) {
    logger.info("Fan tick skipped: advisory lock held");
    return { ok: true as const, leased: false };
  }

  try {
    const liveWindow = await hasLiveSyncWindow(now);
    let sync: Awaited<ReturnType<typeof syncLeonessaCup>> | null = null;
    if (liveWindow) {
      sync = await syncLeonessaCup();
    }

    const kickoff = await dispatchDueMatchStartNotifications(now);
    const goals = await dispatchGoalNotifications(now);
    const results = await dispatchResultNotifications(now);
    const market = await dispatchMarketReminders(now);
    const deadlines = await dispatchPredictionDeadlines(now);
    const settled = await settleDuePredictions();
    const deliveries = await flushFanDeliveries(now);
    const purged = await purgeRevokedPushDevices(now);

    logger.info(
      { liveWindow, kickoff, goals, results, market, deadlines, settled, deliveries, purged },
      "Fan tick completed",
    );

    return {
      ok: true as const,
      leased: true,
      liveWindow,
      sync: sync
        ? {
            matchesRetrieved: sync.matchesRetrieved,
            matchesUpdated: sync.matchesUpdated,
          }
        : null,
      kickoff,
      goals,
      results,
      market,
      deadlines,
      settled,
      deliveries,
      purged,
    };
  } finally {
    await releaseFanTickLock();
  }
}
