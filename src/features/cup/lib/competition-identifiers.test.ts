import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  LEONESSA_CUP_CANONICAL_SLUG,
  LEONESSA_CUP_EDITION_SLUGS,
  LEONESSA_CUP_SEED_SLUG,
  editionForLeonessaCupSlug,
  isLeonessaCupSlug,
  slugForLeonessaCupEdition,
} from "./competition-identifiers";

const seedSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../../../../prisma/seed.mjs"),
  "utf8",
);

describe("Leonessa Cup identifiers", () => {
  it("maps each known edition slug to itself, not to the other row", () => {
    expect(slugForLeonessaCupEdition("runtime")).toBe("leonessa-cup");
    expect(slugForLeonessaCupEdition("seed")).toBe("leonessa-cup-2026");
    expect(LEONESSA_CUP_CANONICAL_SLUG).toBe(LEONESSA_CUP_EDITION_SLUGS.runtime);
    expect(LEONESSA_CUP_SEED_SLUG).toBe(LEONESSA_CUP_EDITION_SLUGS.seed);
    expect(editionForLeonessaCupSlug(LEONESSA_CUP_EDITION_SLUGS.runtime)).toBe("runtime");
    expect(editionForLeonessaCupSlug(LEONESSA_CUP_EDITION_SLUGS.seed)).toBe("seed");
    expect(editionForLeonessaCupSlug(LEONESSA_CUP_EDITION_SLUGS.runtime)).not.toBe("seed");
    expect(editionForLeonessaCupSlug(LEONESSA_CUP_EDITION_SLUGS.seed)).not.toBe("runtime");
    expect(isLeonessaCupSlug(LEONESSA_CUP_SEED_SLUG)).toBe(true);
    expect(isLeonessaCupSlug("other-cup")).toBe(false);
  });

  it("keeps both edition slugs in the seed and attaches teams to leonessa-cup", () => {
    expect(seedSource).toContain(`slug: "${slugForLeonessaCupEdition("runtime")}"`);
    expect(seedSource).toContain(`slug: "${slugForLeonessaCupEdition("seed")}"`);
    const teamUpsertStart = seedSource.indexOf("prisma.team.upsert");
    const teamUpsert = seedSource.slice(teamUpsertStart, seedSource.indexOf("const roles ="));
    expect(teamUpsert).toContain("competitionId: competition.id");
    expect(seedSource.slice(0, teamUpsertStart)).toMatch(
      /const competition = await prisma\.competition\.upsert\(\{[\s\S]*slug: "leonessa-cup"/,
    );
    expect(seedSource).toContain('slug: "leonessa-cup-2026"');
  });
});
