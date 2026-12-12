import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

function walk(dir: string, fileName: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, fileName));
    else if (entry.name === fileName) out.push(full);
  }
  return out.map((abs) => relative(process.cwd(), abs).replaceAll("\\", "/")).sort();
}

const inventoried = [
  ...walk(join(process.cwd(), "src/app/api/admin"), "route.ts"),
  ...walk(join(process.cwd(), "src/app/api/internal"), "route.ts"),
  ...walk(join(process.cwd(), "src/app/api/staff"), "route.ts"),
  ...walk(join(process.cwd(), "src/app/api/representative"), "route.ts"),
  "src/app/api/dev/sandbox-guard.ts",
  ...walk(join(process.cwd(), "src/app/admin"), "page.tsx"),
];

describe("legacy role-guard inventory", () => {
  it("uses requireCapability (or requirePrincipalForPage on admin index) on inventoried surfaces", () => {
    expect(inventoried.length).toBeGreaterThan(10);
    for (const file of inventoried) {
      const source = readFileSync(file, "utf8");
      expect(source).not.toMatch(/require(Any)?Role(ForPage)?\(/);
      if (file === "src/app/admin/page.tsx") {
        expect(source).toContain("requirePrincipalForPage");
        continue;
      }
      expect(source).toMatch(/require(Capability|ScopedWrite|AnyCapability)/);
    }
  });
});
