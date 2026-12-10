export const SUPPORT_MIN_VERIFIED_FANS = 5;

export type SchoolSupportInput = {
  schoolId: string;
  rawXp: number;
  verifiedFans: number;
};

export type SchoolSupportRankingRow = {
  schoolId: string;
  rawXp: number;
  verifiedFans: number;
  score: number;
  eligibleForFirst: boolean;
  rank: number;
  listedAtBottom: boolean;
};

export function scoreSchoolSupport(input: SchoolSupportInput): number {
  if (input.verifiedFans <= 0) return 0;
  return input.rawXp / input.verifiedFans;
}

export function rankSchoolSupport(inputs: SchoolSupportInput[]): SchoolSupportRankingRow[] {
  const rows = inputs.map((input) => ({
    ...input,
    score: scoreSchoolSupport(input),
    eligibleForFirst: input.verifiedFans >= SUPPORT_MIN_VERIFIED_FANS,
  }));
  const eligible = rows
    .filter((row) => row.eligibleForFirst)
    .sort((left, right) => right.score - left.score || left.schoolId.localeCompare(right.schoolId));
  const ineligible = rows
    .filter((row) => !row.eligibleForFirst)
    .sort((left, right) => right.score - left.score || left.schoolId.localeCompare(right.schoolId));
  return [...eligible, ...ineligible].map((row, index) => ({
    ...row,
    rank: index + 1,
    listedAtBottom: !row.eligibleForFirst,
  }));
}
