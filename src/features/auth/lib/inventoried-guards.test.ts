import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const inventoried = [
  "src/app/api/admin/economy/overview/route.ts",
  "src/app/api/admin/economy/adjust/route.ts",
  "src/app/api/admin/fanta/route.ts",
  "src/app/api/dev/sandbox-guard.ts",
  "src/app/api/internal/fanta/scoring/route.ts",
  "src/app/api/internal/notifications/kickoff/route.ts",
  "src/app/admin/economy/page.tsx",
  "src/app/admin/fanta/page.tsx",
  "src/app/admin/leghe/page.tsx",
  "src/app/admin/sandbox/page.tsx",
];

describe("legacy role-guard inventory", () => {
  it("no longer calls requireRole/requireAnyRole on inventoried surfaces", () => {
    for (const file of inventoried) {
      const source = readFileSync(file, "utf8");
      expect(source).not.toMatch(/require(Any)?Role(ForPage)?\(/);
      expect(source).toContain("requireCapability");
    }
  });
});
