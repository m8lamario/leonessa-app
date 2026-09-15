/** Canonical runtime Cup slug used by ESL sync and product reads. */
export const LEONESSA_CUP_CANONICAL_SLUG = "leonessa-cup";

/** Historical seed slug. Dual-read until rows are reconciled; do not assume they are the same Competition. */
export const LEONESSA_CUP_SEED_SLUG = "leonessa-cup-2026";

export const LEONESSA_CUP_SLUG_ALIASES = [LEONESSA_CUP_CANONICAL_SLUG, LEONESSA_CUP_SEED_SLUG] as const;

export function isLeonessaCupSlug(slug: string): boolean {
  return (LEONESSA_CUP_SLUG_ALIASES as readonly string[]).includes(slug);
}
