import "server-only";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { resolveEslCutover } from "@/features/lcs/server/esl-cutover";
import { syncRuntimeCupFromLcs } from "@/features/lcs/server/sync-service";
import {
  processRuntimeCupRankingAfterStaffGrace,
  syncLeonessaCupRespectingStaffGrace,
} from "@/features/matches/server/ranking-after-grace";
import {
  closeDueGoalClipRounds,
  closeDueMvpPolls,
  ensureWeeklyFanRound,
  openMvpPolls,
  stampFinishedMatches,
} from "@/features/fan/server";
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
/** Caps ESL/Fanta work so the tick stays under route `maxDuration` 60s on Vercel Pro. */
export const ESL_SYNC_BUDGET_MS = 40_000;
const LIVE_SYNC_WINDOW_MS = 20 * 60 * 1000;
const DEVICE_PURGE_AFTER_MS = 90 * 24 * 60 * 60 * 1000;

export type FantaSyncTickResult = {
  ran: boolean;
  ok: boolean;
};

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
    return { ran: false as const, ok: true as const };
  }

  try {
    await syncFantasyScoring();
    return { ran: true as const, ok: true as const };
  } catch (error) {
    logger.error({ err: error }, "Periodic fanta scoring sync failed");
    return { ran: true as const, ok: false as const };
  }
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

async function withTimeout<T>(ms: number, work: Promise<T>, message: string): Promise<T> {
  if (ms <= 0) {
    throw Object.assign(new Error(message), { name: "TimeoutError" });
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(Object.assign(new Error(message), { name: "TimeoutError" }));
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function runFanTick(now = new Date()) {
  const holder = crypto.randomUUID();
  const leased = await tryAcquireFanTickLease(holder);
  if (!leased) {
    logger.info("Fan tick skipped: lease held");
    return { ok: true as const, leased: false, fantaSync: { ran: false as const, ok: true as const } };
  }

  try {
    const liveWindow = await hasLiveSyncWindow(now);

    const kickoff = await dispatchDueMatchStartNotifications(now);
    const goals = await dispatchGoalNotifications(now);
    const results = await dispatchResultNotifications(now);
    const market = await dispatchMarketReminders(now);
    const deadlines = await dispatchPredictionDeadlines(now);
    const locked = await lockPredictionsAtKickoff(now);
    const settled = await settleDuePredictions();
    const ranking = await processRuntimeCupRankingAfterStaffGrace(now);
    const deliveries = await flushFanDeliveries(now);
    const purged = await purgeRevokedPushDevices(now);

    const finished = await stampFinishedMatches(now);
    const mvpClosed = await closeDueMvpPolls(now);
    const mvpOpened = await openMvpPolls(now);
    const weekly = await ensureWeeklyFanRound(now);
    const goalClips = await closeDueGoalClipRounds(now);

    // ESL/Fanta last so a slow ESL TTFB cannot starve kickoff, gol, risultati,
    // mercato, scadenze, lock, liquidazione, delivery e purge. I producer gol
    // (lookback 30 min), risultati (3 h) e kickoff (15 min) recuperano al tick
    // successivo (cron ogni 2 min) gli eventi persistiti dal sync di questo tick.
    const eslStartedAt = Date.now();
    const remainingEslBudgetMs = () => ESL_SYNC_BUDGET_MS - (Date.now() - eslStartedAt);

    let fantaSync: FantaSyncTickResult = { ran: false, ok: true };
    let sync: Awaited<ReturnType<typeof syncLeonessaCupRespectingStaffGrace>> | null = null;

    try {
      fantaSync = await withTimeout(
        remainingEslBudgetMs(),
        maybeRunPeriodicFantaSync(now, holder),
        "ESL tick budget exhausted before periodic fanta sync",
      );
    } catch (error) {
      logger.error({ err: error, elapsedMs: Date.now() - eslStartedAt }, "Periodic fanta scoring sync failed");
      fantaSync = { ran: true, ok: false };
    }

    if (liveWindow && !fantaSync.ran) {
      try {
        const cutover = await resolveEslCutover();
        if (cutover === "lcs") {
          sync = await withTimeout(
            remainingEslBudgetMs(),
            syncRuntimeCupFromLcs(),
            "LCS tick budget exhausted before live cup sync",
          );
        } else if (cutover === "esl") {
          sync = await withTimeout(
            remainingEslBudgetMs(),
            syncLeonessaCupRespectingStaffGrace(),
            "ESL tick budget exhausted before live cup sync",
          );
        }
      } catch (error) {
        logger.error({ err: error, elapsedMs: Date.now() - eslStartedAt }, "Live cup sync failed");
      }
    }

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
        ranking,
        deliveries,
        purged,
        finished,
        mvpClosed,
        mvpOpened,
        weekly,
        goalClips,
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
      ranking,
      deliveries,
      purged,
      finished,
      mvpClosed,
      mvpOpened,
      weekly,
      goalClips,
    };
  } finally {
    await releaseFanTickLease(holder);
  }
}
