import { describe, expect, it } from "vitest";

import { rankSchoolSupport } from "./support-ranking";

describe("school support ranking", () => {
  it("keeps schools with fewer than 5 verified fans out of first place", () => {
    const ranked = rankSchoolSupport([
      { schoolId: "small", rawXp: 1000, verifiedFans: 2 },
      { schoolId: "big", rawXp: 100, verifiedFans: 5 },
      { schoolId: "mid", rawXp: 80, verifiedFans: 8 },
    ]);
    expect(ranked[0]?.schoolId).toBe("big");
    expect(ranked[0]?.eligibleForFirst).toBe(true);
    expect(ranked.at(-1)?.schoolId).toBe("small");
    expect(ranked.at(-1)?.listedAtBottom).toBe(true);
  });
});
