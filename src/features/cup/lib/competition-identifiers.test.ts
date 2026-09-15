import { describe, expect, it } from "vitest";

import { LEONESSA_CUP_CANONICAL_SLUG, LEONESSA_CUP_SEED_SLUG, isLeonessaCupSlug } from "./competition-identifiers";

describe("Leonessa Cup identifiers", () => {
  it("treats runtime and seed slugs as aliases of the canonical Cup", () => {
    expect(LEONESSA_CUP_CANONICAL_SLUG).toBe("leonessa-cup");
    expect(isLeonessaCupSlug(LEONESSA_CUP_SEED_SLUG)).toBe(true);
    expect(isLeonessaCupSlug("other-cup")).toBe(false);
  });
});
