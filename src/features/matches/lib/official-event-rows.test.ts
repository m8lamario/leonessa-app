import { describe, expect, it } from "vitest";

import { buildOfficialEventRows } from "./official-event-rows";

describe("buildOfficialEventRows", () => {
  it("hides ASSIST rows and attaches the child name onto the GOAL", () => {
    const rows = buildOfficialEventRows([
      {
        id: "goal-1",
        type: "GOAL",
        minute: 12,
        teamSide: "HOME",
        source: "STAFF",
        voidedAt: null,
        playerId: "scorer",
        parentEventId: null,
        playerName: "Paolo Gol",
      },
      {
        id: "assist-1",
        type: "ASSIST",
        minute: 12,
        teamSide: "HOME",
        source: "STAFF",
        voidedAt: null,
        playerId: "assist",
        parentEventId: "goal-1",
        playerName: "Alex Assist",
      },
      {
        id: "yellow-1",
        type: "YELLOW_CARD",
        minute: 40,
        teamSide: "AWAY",
        source: "STAFF",
        voidedAt: null,
        playerId: "carded",
        parentEventId: null,
        playerName: "Luca Giallo",
      },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      id: "goal-1",
      type: "GOAL",
      assistName: "Alex Assist",
      assist: "Alex Assist",
      assistPlayerId: "assist",
    });
    expect(rows.some((row) => row.type === "ASSIST")).toBe(false);
    expect(rows[1]).toMatchObject({
      type: "YELLOW_CARD",
      playerName: "Luca Giallo",
      assistName: null,
    });
  });

  it("hides voided rows and does not attach a voided assist", () => {
    const rows = buildOfficialEventRows([
      {
        id: "goal-1",
        type: "GOAL",
        minute: 8,
        teamSide: "HOME",
        source: "STAFF",
        voidedAt: null,
        playerId: "scorer",
        parentEventId: null,
        playerName: "Paolo Gol",
      },
      {
        id: "assist-1",
        type: "ASSIST",
        minute: 8,
        teamSide: "HOME",
        source: "STAFF",
        voidedAt: new Date(),
        playerId: "assist",
        parentEventId: "goal-1",
        playerName: "Alex Assist",
      },
      {
        id: "void-goal",
        type: "GOAL",
        minute: 9,
        teamSide: "AWAY",
        source: "STAFF",
        voidedAt: new Date(),
        playerId: null,
        parentEventId: null,
        playerName: null,
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.assistName).toBeNull();
  });
});
