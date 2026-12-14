import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

describe("sync-service staff guard (source contract)", () => {
  const source = readFileSync(join(process.cwd(), "src/features/cup/server/sync-service.ts"), "utf8");

  it("writes match rows only when managedBy is still ESL", () => {
    expect(source).toMatch(/updateMany\(\s*\{[\s\S]*managedBy:\s*"ESL"/);
  });

  it("uses optional chaining on TeamMember.user name fields", () => {
    expect(source).toContain("player.user?.name");
    expect(source).toContain("player.user?.surname");
  });
});
