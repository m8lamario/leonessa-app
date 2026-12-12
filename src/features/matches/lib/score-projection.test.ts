import { describe, expect, it } from "vitest";

import { projectOfficialScore } from "./score-projection";

describe("projectOfficialScore", () => {
  it("counts a goal without scorer on the required side", () => {
    expect(
      projectOfficialScore(
        [{ type: "GOAL", teamSide: "HOME", source: "STAFF", voidedAt: null }],
        "STAFF",
      ),
    ).toEqual({ homeScore: 1, awayScore: 0 });
  });

  it("adds an own goal to the opposite side", () => {
    expect(
      projectOfficialScore(
        [{ type: "OWN_GOAL", teamSide: "HOME", source: "STAFF", voidedAt: null }],
        "STAFF",
      ),
    ).toEqual({ homeScore: 0, awayScore: 1 });
  });

  it("ignores voided events", () => {
    expect(
      projectOfficialScore(
        [
          { type: "GOAL", teamSide: "HOME", source: "STAFF", voidedAt: null },
          { type: "GOAL", teamSide: "HOME", source: "STAFF", voidedAt: new Date() },
        ],
        "STAFF",
      ),
    ).toEqual({ homeScore: 1, awayScore: 0 });
  });

  it("ignores ESL events when the match is staff-managed", () => {
    expect(
      projectOfficialScore(
        [
          { type: "GOAL", teamSide: "HOME", source: "ESL", voidedAt: null },
          { type: "GOAL", teamSide: "AWAY", source: "STAFF", voidedAt: null },
        ],
        "STAFF",
      ),
    ).toEqual({ homeScore: 0, awayScore: 1 });
  });

  it("does not move the score for an assist", () => {
    expect(
      projectOfficialScore(
        [
          { type: "GOAL", teamSide: "HOME", source: "STAFF", voidedAt: null },
          { type: "ASSIST", teamSide: "HOME", source: "STAFF", voidedAt: null },
        ],
        "STAFF",
      ),
    ).toEqual({ homeScore: 1, awayScore: 0 });
  });

  it("does not move the score for yellow or red cards", () => {
    expect(
      projectOfficialScore(
        [
          { type: "GOAL", teamSide: "HOME", source: "STAFF", voidedAt: null },
          { type: "YELLOW_CARD", teamSide: "HOME", source: "STAFF", voidedAt: null },
          { type: "RED_CARD", teamSide: "AWAY", source: "STAFF", voidedAt: null },
        ],
        "STAFF",
      ),
    ).toEqual({ homeScore: 1, awayScore: 0 });
  });
});
