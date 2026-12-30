import { describe, expect, it } from "vitest";

import { rosterPlayersFromPage } from "./roster-page";

describe("rosterPlayersFromPage", () => {
  it("reads players or items arrays, including empty ones", () => {
    expect(rosterPlayersFromPage({ players: [{ playerId: "p1" }] })).toEqual([{ playerId: "p1" }]);
    expect(rosterPlayersFromPage({ items: [{ playerId: "p2" }] })).toEqual([{ playerId: "p2" }]);
    expect(rosterPlayersFromPage({ players: [] })).toEqual([]);
  });

  it("throws when the page has no players/items array", () => {
    expect(() => rosterPlayersFromPage({})).toThrow(/missing players\/items array/);
    expect(() => rosterPlayersFromPage({ players: null, items: undefined })).toThrow(
      /missing players\/items array/,
    );
  });
});
