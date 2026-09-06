import "server-only";

import { prisma } from "@/lib/prisma";
import {
  FALLBACK_LEVEL_THRESHOLDS,
  type LevelThreshold,
} from "@/features/rewards/levels";

let cache: { loadedAt: number; thresholds: LevelThreshold[] } | null = null;
const CACHE_TTL_MS = 15_000;

export function invalidateEconomyLevelCache() {
  cache = null;
}

export async function getActiveLevelThresholds(): Promise<LevelThreshold[]> {
  if (cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) {
    return cache.thresholds;
  }

  const rows = await prisma.economyLevel.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { level: "asc" }],
    select: { level: true, xpRequired: true, name: true },
  });

  const thresholds =
    rows.length > 0
      ? rows.map((row) => ({
          level: row.level,
          xpRequired: row.xpRequired,
          name: row.name,
        }))
      : FALLBACK_LEVEL_THRESHOLDS.map((row) => ({ ...row }));

  cache = { loadedAt: Date.now(), thresholds };
  return thresholds;
}
