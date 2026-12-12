import { describe, expect, it } from "vitest";

import { toScorableMatch } from "./to-scorable-match";

describe("toScorableMatch", () => {
  it("passes ASSIST events through with the assistant playerId", () => {
    const scorable = toScorableMatch({
      homeTeamId: "home",
      awayTeamId: "away",
      homeScore: 1,
      awayScore: 0,
      managedBy: "STAFF",
      events: [
        { playerId: "scorer", type: "GOAL", source: "STAFF", voidedAt: null },
        { playerId: "assist", type: "ASSIST", source: "STAFF", voidedAt: null },
      ],
    });
    expect(scorable.events).toEqual([
      { playerId: "scorer", type: "GOAL" },
      { playerId: "assist", type: "ASSIST" },
    ]);
  });

  it("drops a voided assist and leftover ESL events on a STAFF match", () => {
    const scorable = toScorableMatch({
      homeTeamId: "home",
      awayTeamId: "away",
      homeScore: 0,
      awayScore: 0,
      managedBy: "STAFF",
      events: [
        { playerId: "assist", type: "ASSIST", source: "STAFF", voidedAt: new Date() },
        { playerId: "esl", type: "ASSIST", source: "ESL", voidedAt: null },
      ],
    });
    expect(scorable.events).toEqual([]);
  });
});
