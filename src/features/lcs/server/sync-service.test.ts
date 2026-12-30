import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("LCS sports sync order", () => {
  it("imports the roster before projecting match events when includeRoster is on", () => {
    const source = readFileSync(new URL("./sync-service.ts", import.meta.url), "utf8");
    const sports = source.slice(
      source.indexOf("export async function syncMappedCompetitionSports"),
      source.indexOf("async function assignJerseyNumber"),
    );
    const skipAt = sports.indexOf("skipEvents: importRoster");
    const rosterAt = sports.indexOf("syncMappedCompetitionRoster");
    const eventsAt = sports.lastIndexOf("projectMatchEvents");
    expect(skipAt).toBeGreaterThan(-1);
    expect(rosterAt).toBeGreaterThan(skipAt);
    expect(eventsAt).toBeGreaterThan(rosterAt);
  });
});
