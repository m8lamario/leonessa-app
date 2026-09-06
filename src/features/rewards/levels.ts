export type LevelThreshold = {
  level: number;
  xpRequired: number;
  name: string;
};

export const FALLBACK_LEVEL_THRESHOLDS: LevelThreshold[] = [
  { level: 1, xpRequired: 0, name: "Livello 1" },
  { level: 2, xpRequired: 250, name: "Livello 2" },
  { level: 3, xpRequired: 500, name: "Livello 3" },
  { level: 4, xpRequired: 1000, name: "Livello 4" },
  { level: 5, xpRequired: 1750, name: "Livello 5" },
  { level: 6, xpRequired: 2750, name: "Livello 6" },
  { level: 7, xpRequired: 4000, name: "Livello 7" },
  { level: 8, xpRequired: 5500, name: "Livello 8" },
  { level: 9, xpRequired: 7500, name: "Livello 9" },
  { level: 10, xpRequired: 10000, name: "Livello 10" },
];

/** @deprecated Use FALLBACK_LEVEL_THRESHOLDS. Kept as seed defaults. */
export const LEVEL_THRESHOLDS = FALLBACK_LEVEL_THRESHOLDS;

export type Level = number;

export type LevelProgress = {
  level: number;
  name: string;
  currentXP: number;
  currentLevelXP: number;
  nextLevelXP: number | null;
  progressXP: number;
  progressPercent: number;
  isMaxLevel: boolean;
  currentLP: number;
  currentLevelLP: number;
  nextLevelLP: number | null;
  progressLP: number;
};

function assertNonNegativeXP(xp: number) {
  if (!Number.isInteger(xp) || xp < 0) {
    throw new RangeError("Gli XP devono essere un intero maggiore o uguale a zero.");
  }
}

function sortedThresholds(thresholds: readonly LevelThreshold[]) {
  return [...thresholds].sort((left, right) => left.xpRequired - right.xpRequired || left.level - right.level);
}

export function getLevelForXP(
  xp: number,
  thresholds: readonly LevelThreshold[] = FALLBACK_LEVEL_THRESHOLDS,
): number {
  assertNonNegativeXP(xp);
  const rows = sortedThresholds(thresholds);
  if (rows.length === 0) return 1;

  let currentLevel = rows[0].level;
  for (const threshold of rows) {
    if (xp < threshold.xpRequired) break;
    currentLevel = threshold.level;
  }
  return currentLevel;
}

/** @deprecated Levels are based on XP. Prefer getLevelForXP. */
export function getLevelForLP(
  xp: number,
  thresholds: readonly LevelThreshold[] = FALLBACK_LEVEL_THRESHOLDS,
): number {
  return getLevelForXP(xp, thresholds);
}

export function getLevelProgress(
  xp: number,
  thresholds: readonly LevelThreshold[] = FALLBACK_LEVEL_THRESHOLDS,
): LevelProgress {
  assertNonNegativeXP(xp);

  const rows = sortedThresholds(thresholds);
  const fallback = rows[0] ?? FALLBACK_LEVEL_THRESHOLDS[0];
  const level = rows.length === 0 ? 1 : getLevelForXP(xp, rows);
  const currentThreshold = rows.find((row) => row.level === level) ?? fallback;
  const nextThreshold = rows.find((row) => row.level === level + 1) ?? rows.find((row) => row.xpRequired > currentThreshold.xpRequired) ?? null;

  if (!nextThreshold) {
    return {
      level,
      name: currentThreshold.name,
      currentXP: xp,
      currentLevelXP: currentThreshold.xpRequired,
      nextLevelXP: null,
      progressXP: Math.max(0, xp - currentThreshold.xpRequired),
      progressPercent: 100,
      isMaxLevel: true,
      currentLP: xp,
      currentLevelLP: currentThreshold.xpRequired,
      nextLevelLP: null,
      progressLP: Math.max(0, xp - currentThreshold.xpRequired),
    };
  }

  const levelSpan = Math.max(1, nextThreshold.xpRequired - currentThreshold.xpRequired);
  const progressXP = xp - currentThreshold.xpRequired;

  return {
    level,
    name: currentThreshold.name,
    currentXP: xp,
    currentLevelXP: currentThreshold.xpRequired,
    nextLevelXP: nextThreshold.xpRequired,
    progressXP,
    progressPercent: Math.min(100, Math.floor((progressXP / levelSpan) * 100)),
    isMaxLevel: false,
    currentLP: xp,
    currentLevelLP: currentThreshold.xpRequired,
    nextLevelLP: nextThreshold.xpRequired,
    progressLP: progressXP,
  };
}
