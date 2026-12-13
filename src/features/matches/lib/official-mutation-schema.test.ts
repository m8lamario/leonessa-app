import { describe, expect, it } from "vitest";

import { officialMutationBodySchema } from "./official-mutation-schema";

const base = {
  clientMutationId: "11111111-1111-4111-8111-111111111111",
  expectedVersion: 0,
};

describe("officialMutationBodySchema", () => {
  it("requires a minute for goals, own goals and cards", () => {
    for (const kind of ["GOAL", "OWN_GOAL", "YELLOW_CARD", "RED_CARD"] as const) {
      const parsed = officialMutationBodySchema.safeParse({ ...base, kind, teamSide: "HOME" });
      expect(parsed.success).toBe(false);
    }
  });

  it("accepts an optional assistPlayerId on GOAL", () => {
    const parsed = officialMutationBodySchema.parse({
      ...base,
      kind: "GOAL",
      teamSide: "HOME",
      playerId: "scorer",
      assistPlayerId: "assist",
      minute: 12,
    });
    expect(parsed.assistPlayerId).toBe("assist");
  });

  it("accepts YELLOW_CARD and RED_CARD kinds", () => {
    expect(
      officialMutationBodySchema.parse({
        ...base,
        kind: "YELLOW_CARD",
        teamSide: "HOME",
        playerId: "p1",
        minute: 40,
      }).kind,
    ).toBe("YELLOW_CARD");
    expect(
      officialMutationBodySchema.parse({
        ...base,
        kind: "RED_CARD",
        teamSide: "AWAY",
        playerId: "p1",
        minute: 88,
      }).kind,
    ).toBe("RED_CARD");
  });
});
