import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "cup") continue;
      out.push(...walk(full));
      continue;
    }
    if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

describe("officialMatchEventsWhere inventory", () => {
  it("requires the helper on prisma.matchEvent.findMany/count outside cup/", () => {
    const root = join(process.cwd(), "src");
    const files = walk(root).map((abs) => relative(process.cwd(), abs).replaceAll("\\", "/"));
    const offenders: string[] = [];
    for (const file of files) {
      if (file.includes("/cup/")) continue;
      const source = readFileSync(file, "utf8");
      if (!/prisma\.matchEvent\.(findMany|count)\s*\(/.test(source)) continue;
      if (!source.includes("officialMatchEventsWhere")) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});
