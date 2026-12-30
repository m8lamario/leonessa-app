import { describe, expect, it } from "vitest";

import { overlayRosterSides } from "./staff-roster";

describe("overlayRosterSides", () => {
  it("splits players by local teamId and drops duplicates", () => {
    const result = overlayRosterSides({
      homeTeamId: "home",
      awayTeamId: "away",
      players: [
        { localId: "p1", teamId: "home", name: "Anna B.", jerseyNumber: 10 },
        { localId: "p2", teamId: "away", name: "Luca C.", jerseyNumber: 7 },
        { localId: "p1", teamId: "home", name: "Anna B. dup", jerseyNumber: 10 },
        { localId: "p3", teamId: "other", name: "Skip", jerseyNumber: 1 },
      ],
    });
    expect(result.home).toEqual([{ id: "p1", name: "Anna B.", jerseyNumber: 10 }]);
    expect(result.away).toEqual([{ id: "p2", name: "Luca C.", jerseyNumber: 7 }]);
  });

  it("does not dump unmatched players onto away", () => {
    const result = overlayRosterSides({
      homeTeamId: "home",
      awayTeamId: "away",
      players: [{ localId: "p9", teamId: "home", name: "Casa", jerseyNumber: 9 }],
    });
    expect(result.away).toEqual([]);
    expect(result.home).toHaveLength(1);
  });
});
