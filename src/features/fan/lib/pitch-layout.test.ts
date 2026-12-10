import { describe, expect, it } from "vitest";

import { FORMATION_1_2_2, pitchPositions } from "./pitch-layout";

describe("pitchPositions 1-2-2", () => {
  it("places five players on unique slots, including two attackers", () => {
    const spots = pitchPositions(["ATTACCANTE", "ATTACCANTE", "PORTIERE", "DIFENSORE", "DIFENSORE"]);
    const keys = spots.map((spot) => `${spot.x},${spot.y}`);
    expect(new Set(keys).size).toBe(5);
    expect(spots).toHaveLength(5);
  });

  it("keeps tokens inside the field so they do not clip at 320px", () => {
    const spots = pitchPositions(["PORTIERE", "DIFENSORE", "DIFENSORE", "ATTACCANTE", "ATTACCANTE"]);
    for (const spot of spots) {
      expect(spot.x).toBeGreaterThanOrEqual(20);
      expect(spot.x).toBeLessThanOrEqual(80);
      expect(spot.y).toBeGreaterThanOrEqual(18);
      expect(spot.y).toBeLessThanOrEqual(86);
    }
  });

  it("uses the fixed 1-2-2 coordinates", () => {
    expect(FORMATION_1_2_2).toHaveLength(5);
    const spots = pitchPositions(["PORTIERE", "DIFENSORE", "CENTROCAMPISTA", "ATTACCANTE", "ATTACCANTE"]);
    const used = new Set(spots.map((spot) => `${spot.x},${spot.y}`));
    for (const slot of FORMATION_1_2_2) {
      expect(used.has(`${slot.x},${slot.y}`)).toBe(true);
    }
  });
});
