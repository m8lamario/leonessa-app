import { describe, expect, it } from "vitest";

import {
  isReservedLcsFantasyRound,
  liveSnapshotToInboundEvents,
  mapLcsEventsToLocal,
  reservedFantasyRound,
  unknownExternalPlayerIds,
} from "./event-mapping";
import { normalizeLcsPositionToFantasyRole } from "./fantasy-role";

describe("LCS fantasy event mapping", () => {
  it("maps goal+assist, own goal and cards, ignoring deleted and shootout", () => {
    const { active, voidedExternalIds } = mapLcsEventsToLocal([
      {
        eventId: "g1",
        type: "goal",
        minute: 12,
        teamId: "t1",
        playerId: "p1",
        assistPlayerId: "p2",
        goalKind: "regular",
        shootout: false,
        deleted: false,
      },
      {
        eventId: "og1",
        type: "goal",
        minute: 40,
        playerId: "p3",
        goalKind: "own_goal",
      },
      { eventId: "y1", type: "yellow_card", minute: 55, playerId: "p4" },
      { eventId: "r1", type: "red_card", minute: 70, playerId: "p5" },
      { eventId: "s1", type: "substitution", minute: 60, playerId: "p6", playerOutId: "p4" },
      { eventId: "pen", type: "goal", minute: 120, playerId: "p1", goalKind: "penalty", shootout: true },
      { eventId: "del", type: "goal", minute: 8, playerId: "p1", deleted: true },
    ]);

    expect(active.map((row) => row.type)).toEqual(["GOAL", "ASSIST", "OWN_GOAL", "YELLOW_CARD", "RED_CARD"]);
    expect(active.find((row) => row.type === "ASSIST")).toMatchObject({
      externalPlayerId: "p2",
      relatedExternalPlayerId: "p1",
      parentExternalEventId: "g1",
    });
    expect(voidedExternalIds).toEqual(["pen", "del"]);
  });

  it("keeps fantasy rounds independent from UTC dates", () => {
    const a = reservedFantasyRound("matchday-1");
    const b = reservedFantasyRound("matchday-2");
    expect(a).toBeGreaterThanOrEqual(1_000_000);
    expect(a).toBeLessThan(2_000_000);
    expect(a).not.toBe(b);
    expect(a).not.toBe(20261230);
    expect(isReservedLcsFantasyRound(a)).toBe(true);
    expect(isReservedLcsFantasyRound(20261230)).toBe(false);
    expect(isReservedLcsFantasyRound(20990102)).toBe(false);
  });

  it("lists unknown external player ids so the first sync can refresh the roster", () => {
    const { active } = mapLcsEventsToLocal([
      { eventId: "g1", type: "goal", minute: 12, playerId: "p1", assistPlayerId: "p2" },
      { eventId: "y1", type: "yellow_card", minute: 20, playerId: "p1" },
    ]);
    expect(unknownExternalPlayerIds(active, new Set(["p1"]))).toEqual(["p2"]);
    expect(unknownExternalPlayerIds(active, new Set(["p1", "p2"]))).toEqual([]);
  });

  it("copies live snapshot events without inventing player ids", () => {
    const inbound = liveSnapshotToInboundEvents([
      { eventId: "e1", type: "goal", minute: 9, teamId: "t1", playerId: null, shootout: false },
    ]);
    expect(inbound).toEqual([
      {
        eventId: "e1",
        type: "goal",
        minute: 9,
        teamId: "t1",
        playerId: null,
        assistPlayerId: null,
        playerOutId: null,
        goalKind: undefined,
        shootout: false,
        deleted: undefined,
      },
    ]);
  });
});

describe("LCS position normalizer", () => {
  it("maps common labels and falls back to centrocampista", () => {
    expect(normalizeLcsPositionToFantasyRole("Portiere")).toBe("PORTIERE");
    expect(normalizeLcsPositionToFantasyRole("GK")).toBe("PORTIERE");
    expect(normalizeLcsPositionToFantasyRole("Dif")).toBe("DIFENSORE");
    expect(normalizeLcsPositionToFantasyRole("ATT")).toBe("ATTACCANTE");
    expect(normalizeLcsPositionToFantasyRole("mystery")).toBe("CENTROCAMPISTA");
    expect(normalizeLcsPositionToFantasyRole(null)).toBe("CENTROCAMPISTA");
  });
});
