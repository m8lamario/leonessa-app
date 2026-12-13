import "server-only";

import { LEONESSA_CUP_CANONICAL_SLUG } from "@/features/cup/lib/competition-identifiers";
import { processFinishedMatches, syncLeonessaCup } from "@/features/cup/server";
import { staffGraceCutoff } from "@/features/matches/lib/staff-grace";
import { prisma } from "@/lib/prisma";

/** A hold older than this was left behind by a killed invocation: release it. */
const STALE_HOLD_MS = 10 * 60 * 1000;

async function releaseStaleHolds(now: Date) {
  await prisma.match.updateMany({
    where: {
      managedBy: "STAFF",
      rankingHeldAt: { lt: new Date(now.getTime() - STALE_HOLD_MS) },
    },
    data: { rankingProcessed: false, rankingHeldAt: null },
  });
}

async function holdStaffMatchesInsideGrace(now = new Date()) {
  await releaseStaleHolds(now);
  const cutoff = staffGraceCutoff(now);
  const held = await prisma.match.findMany({
    where: {
      managedBy: "STAFF",
      status: "FINISHED",
      rankingProcessed: false,
      deletedAt: null,
      OR: [{ finishedAt: null }, { finishedAt: { gt: cutoff } }],
    },
    select: { id: true },
  });
  const heldIds = held.map((row) => row.id);
  // Unique token: release only the rows this invocation actually held.
  const heldAt = new Date();
  if (heldIds.length > 0) {
    await prisma.match.updateMany({
      where: { id: { in: heldIds }, rankingProcessed: false, rankingHeldAt: null },
      data: { rankingProcessed: true, rankingHeldAt: heldAt },
    });
  }
  return { heldIds, heldAt };
}

async function releaseStaffMatchesInsideGrace({ heldIds, heldAt }: { heldIds: string[]; heldAt: Date }) {
  if (heldIds.length === 0) return;
  await prisma.match.updateMany({
    where: { id: { in: heldIds }, managedBy: "STAFF", rankingHeldAt: heldAt },
    data: { rankingProcessed: false, rankingHeldAt: null },
  });
}

/**
 * ranking-engine cannot be edited in this PR. Hold rankingProcessed on STAFF
 * matches still inside the 5-minute grace window, run `fn`, then release.
 */
export async function withStaffGraceRankingHold<T>(now: Date, fn: () => Promise<T>): Promise<T> {
  const hold = await holdStaffMatchesInsideGrace(now);
  try {
    return await fn();
  } finally {
    await releaseStaffMatchesInsideGrace(hold);
  }
}

/**
 * Calls ranking-engine without modifying cup/. STAFF matches still inside the
 * 5-minute grace window are held (rankingProcessed true) then released.
 */
export async function processFinishedMatchesAfterStaffGrace(competitionId: string, now = new Date()) {
  return withStaffGraceRankingHold(now, () => processFinishedMatches(competitionId));
}

/** ESL sync still ranks inside cup/; wrap so in-window STAFF matches are skipped. */
export async function syncLeonessaCupRespectingStaffGrace(now = new Date()) {
  return withStaffGraceRankingHold(now, () => syncLeonessaCup());
}

export async function processRuntimeCupRankingAfterStaffGrace(now = new Date()) {
  const competition = await prisma.competition.findFirst({
    where: { slug: LEONESSA_CUP_CANONICAL_SLUG, deletedAt: null },
    select: { id: true },
  });
  if (!competition) return { processed: 0 };
  return processFinishedMatchesAfterStaffGrace(competition.id, now);
}
