export const DAILY_CHECKIN_SLUG = "checkin" as const;
export const DAILY_PREDICTION_SLUG = "prediction" as const;

export type DailyChallengeSlug = typeof DAILY_CHECKIN_SLUG | typeof DAILY_PREDICTION_SLUG;

export const DAILY_CHALLENGE_KEYS = {
  checkin: "daily.checkin",
  prediction: "daily.prediction",
} as const satisfies Record<DailyChallengeSlug, `daily.${string}`>;

export const DAILY_LP_CAP = 15;
export const DAILY_XP_CAP = 25;

export type DailyChallengeView = {
  slug: DailyChallengeSlug;
  sourceKey: string;
  title: string;
  description: string;
  rewardLp: number;
  rewardXp: number;
  enabled: boolean;
  claimed: boolean;
};

export function isDailyChallengeSlug(value: unknown): value is DailyChallengeSlug {
  return value === DAILY_CHECKIN_SLUG || value === DAILY_PREDICTION_SLUG;
}

export function sourceKeyForDailySlug(slug: DailyChallengeSlug) {
  return DAILY_CHALLENGE_KEYS[slug];
}

export function truncateToDailyCap(input: {
  alreadyLp: number;
  alreadyXp: number;
  wantLp: number;
  wantXp: number;
  lpCap?: number;
  xpCap?: number;
}) {
  const lpCap = input.lpCap ?? DAILY_LP_CAP;
  const xpCap = input.xpCap ?? DAILY_XP_CAP;
  const remainingLp = Math.max(0, lpCap - Math.max(0, input.alreadyLp));
  const remainingXp = Math.max(0, xpCap - Math.max(0, input.alreadyXp));
  const lp = Math.min(Math.max(0, input.wantLp), remainingLp);
  const xp = Math.min(Math.max(0, input.wantXp), remainingXp);
  return {
    lp,
    xp,
    truncated: lp < input.wantLp || xp < input.wantXp,
  };
}
