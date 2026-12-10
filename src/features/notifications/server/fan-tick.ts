import "server-only";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { syncLeonessaCup } from "@/features/cup/server";
import { syncFantasyScoring } from "@/features/fanta/server";
import { lockPredictionsAtKickoff, settleDuePredictions } from "@/features/predictions/server";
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
export const FAN_TICK_LEASE_NAME = "fan-tick";
export const FANTA_SYNC_LEASE_NAME = "fanta-sync";
export const FANTA_SYNC_INTERVAL_MS = 30 * 60 * 1000;
const LIVE_SYNC_WINDOW_MS = 20 * 60 * 1000;
const DEVICE_PURGE_AFTER_MS = 90 * 24 * 60 * 60 * 1000;

export async function tryAcquireFanTickLease(holder: string) {
  const rows = await prisma.$queryRaw<Array<{ holder: string }>>`
    INSERT INTO "CronLease" ("name", "lockedUntil", "holder", "updatedAt")
    VALUES (${FAN_TICK_LEASE_NAME}, now() + interval '110 seconds', ${holder}, now())
    ON CONFLICT ("name") DO UPDATE
    SET
      "lockedUntil" = now() + interval '110 seconds',
      "holder" = ${holder},
      "updatedAt" = now()
    WHERE "CronLease"."lockedUntil" < now()
    RETURNING "holder"
  `;
  return Boolean(rows[0]?.holder);
}

export async function releaseFanTickLease(holder: string) {
  await prisma.$executeRaw`
    UPDATE "CronLease"
    SET "lockedUntil" = now(), "updatedAt" = now()
    WHERE "name" = ${FAN_TICK_LEASE_NAME} AND "holder" = ${holder}
  `;
}

export async function tryAcquireFantaSyncLease(now: Date, holder = FANTA_SYNC_LEASE_NAME) {
  const nextAllowed = new Date(now.getTime() + FANTA_SYNC_INTERVAL_MS);
  const rows = await prisma.$queryRaw<Array<{ name: string }>>`
    INSERT INTO "CronLease" ("name", "lockedUntil", "holder", "updatedAt")
    VALUES (${FANTA_SYNC_LEASE_NAME}, ${nextAllowed}, ${holder}, now())
    ON CONFLICT ("name") DO UPDATE
    SET
      "lockedUntil" = ${nextAllowed},
      "holder" = ${holder},
      "updatedAt" = now()
    WHERE "CronLease"."lockedUntil" <= ${now}
    RETURNING "name"
  `;
  return Boolean(rows[0]?.name);
}

export async function maybeRunPeriodicFantaSync(now: Date, holder = FANTA_SYNC_LEASE_NAME) {
  const acquired = await tryAcquireFantaSyncLease(now, holder);
  if (!acquired) {
    return { ran: false as const };
  }

  try {
    await syncFantasyScoring();
  } catch (error) {
    logger.error({ err: error }, "Periodic fanta scoring sync failed");
  }

  return { ran: true as const };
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
  const holder = crypto.randomUUID();
  const leased = await tryAcquireFanTickLease(holder);
  if (!leased) {
    logger.info("Fan tick skipped: lease held");
    return { ok: true as const, leased: false, fantaSync: { ran: false as const } };
  }

  try {
    const liveWindow = await hasLiveSyncWindow(now);
    const fantaSync = await maybeRunPeriodicFantaSync(now, holder);
    let sync: Awaited<ReturnType<typeof syncLeonessaCup>> | null = null;
    if (liveWindow && !fantaSync.ran) {
      sync = await syncLeonessaCup();
    }

    const kickoff = await dispatchDueMatchStartNotifications(now);
    const goals = await dispatchGoalNotifications(now);
    const results = await dispatchResultNotifications(now);
    const market = await dispatchMarketReminders(now);
    const deadlines = await dispatchPredictionDeadlines(now);
    const locked = await lockPredictionsAtKickoff(now);
    const settled = await settleDuePredictions();
    const deliveries = await flushFanDeliveries(now);
    const purged = await purgeRevokedPushDevices(now);

    logger.info(
      {
        liveWindow,
        fantaSync,
        kickoff,
        goals,
        results,
        market,
        deadlines,
        locked,
        settled,
        deliveries,
        purged,
      },
      "Fan tick completed",
    );

    return {
      ok: true as const,
      leased: true,
      liveWindow,
      fantaSync,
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
      locked,
      settled,
      deliveries,
      purged,
    };
  } finally {
    await releaseFanTickLease(holder);
  }
}
