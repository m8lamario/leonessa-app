import { describe, expect, it } from "vitest";

import { buildWeekShortlist, weekRoundStatus, weekShortlistStatus } from "./shortlist";

describe("weekly shortlist", () => {
  it("ranks by event points, then goals, then fewer cards, then playerId", () => {
    const ranked = buildWeekShortlist([
      { playerId: "b", type: "GOAL" },
      { playerId: "a", type: "GOAL" },
      { playerId: "a", type: "YELLOW_CARD" },
      { playerId: "c", type: "ASSIST" },
      { playerId: "d", type: "GOAL" },
      { playerId: "d", type: "GOAL" },
      { playerId: "e", type: "GOAL" },
      { playerId: "f", type: "RED_CARD" },
    ]);
    expect(ranked.map((row) => row.playerId)).toEqual(["d", "b", "e", "a", "c"]);
    expect(ranked[0]?.goals).toBe(2);
  });

  it("is EMPTY below 3 qualified players and never pads with zeros", () => {
    const two = buildWeekShortlist([
      { playerId: "a", type: "GOAL" },
      { playerId: "b", type: "GOAL" },
      { playerId: "c", type: "YELLOW_CARD" },
    ]);
    expect(two).toHaveLength(2);
    expect(weekShortlistStatus(two)).toBe("EMPTY");
    expect(weekShortlistStatus(buildWeekShortlist([
      { playerId: "a", type: "GOAL" },
      { playerId: "b", type: "GOAL" },
      { playerId: "c", type: "GOAL" },
    ]))).toBe("OPEN");
  });

  it("waits for admin when matches were played but too few linked events", () => {
    expect(weekRoundStatus({ qualified: 2, finishedMatchCount: 3 })).toBe("AWAITING_ADMIN");
    expect(weekRoundStatus({ qualified: 0, finishedMatchCount: 1 })).toBe("AWAITING_ADMIN");
    expect(weekRoundStatus({ qualified: 0, finishedMatchCount: 0 })).toBe("EMPTY");
    expect(weekRoundStatus({ qualified: 3, finishedMatchCount: 1 })).toBe("OPEN");
  });
});
