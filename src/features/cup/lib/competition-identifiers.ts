/** Known Leonessa Cup edition slugs. Each slug maps to its own Competition row. */
export const LEONESSA_CUP_EDITION_SLUGS = {
  /** Slug product reads use today. Not confirmed as the “current year” edition. */
  runtime: "leonessa-cup",
  /** Slug the seed attaches teams/rosters to. Not confirmed as the past edition. */
  seed: "leonessa-cup-2026",
} as const;

export type LeonessaCupEdition = keyof typeof LEONESSA_CUP_EDITION_SLUGS;

export const LEONESSA_CUP_CANONICAL_SLUG = LEONESSA_CUP_EDITION_SLUGS.runtime;
export const LEONESSA_CUP_SEED_SLUG = LEONESSA_CUP_EDITION_SLUGS.seed;

export const LEONESSA_CUP_KNOWN_SLUGS = [
  LEONESSA_CUP_EDITION_SLUGS.runtime,
  LEONESSA_CUP_EDITION_SLUGS.seed,
] as const;

/** @deprecated Use LEONESSA_CUP_KNOWN_SLUGS. Kept as a list of known edition slugs, not aliases of one row. */
export const LEONESSA_CUP_SLUG_ALIASES = LEONESSA_CUP_KNOWN_SLUGS;

export function slugForLeonessaCupEdition(edition: LeonessaCupEdition): string {
  return LEONESSA_CUP_EDITION_SLUGS[edition];
}

export function editionForLeonessaCupSlug(slug: string): LeonessaCupEdition | null {
  if (slug === LEONESSA_CUP_EDITION_SLUGS.runtime) return "runtime";
  if (slug === LEONESSA_CUP_EDITION_SLUGS.seed) return "seed";
  return null;
}

/** True when `slug` is a known Leonessa Cup edition, not that it shares a Competition row. */
export function isLeonessaCupSlug(slug: string): boolean {
  return editionForLeonessaCupSlug(slug) !== null;
}
