import { describe, expect, it } from "vitest";

import { AppError } from "@/utils/errors";

import {
  assertCardPlayerRules,
  assertGoalAssistRules,
  isAssistChildVoidForbidden,
} from "./official-mutation-rules";

describe("assertGoalAssistRules", () => {
  it("allows a goal without assist", () => {
    expect(() =>
      assertGoalAssistRules({ kind: "GOAL", playerId: "scorer" }),
    ).not.toThrow();
  });

  it("rejects an assist without a scorer", () => {
    expect(() =>
      assertGoalAssistRules({ kind: "GOAL", assistPlayerId: "assist" }),
    ).toThrow(AppError);
    try {
      assertGoalAssistRules({ kind: "GOAL", assistPlayerId: "assist" });
    } catch (error) {
      expect(error).toMatchObject({ code: "BAD_REQUEST", status: 400 });
    }
  });

  it("rejects an assist on an own goal", () => {
    try {
      assertGoalAssistRules({
        kind: "OWN_GOAL",
        playerId: "scorer",
        assistPlayerId: "assist",
      });
      throw new Error("expected throw");
    } catch (error) {
      expect(error).toMatchObject({
        code: "BAD_REQUEST",
        message: "L'assist non è ammesso su un autogol.",
      });
    }
  });

  it("rejects the scorer as assistant", () => {
    try {
      assertGoalAssistRules({
        kind: "GOAL",
        playerId: "same",
        assistPlayerId: "same",
      });
      throw new Error("expected throw");
    } catch (error) {
      expect(error).toMatchObject({
        code: "BAD_REQUEST",
        message: "L'assistente deve essere diverso dal marcatore.",
      });
    }
  });
});

describe("assertCardPlayerRules", () => {
  it("requires a player and a side", () => {
    try {
      assertCardPlayerRules({ kind: "YELLOW_CARD", teamSide: "HOME" });
      throw new Error("expected throw");
    } catch (error) {
      expect(error).toMatchObject({ code: "BAD_REQUEST", status: 400 });
    }
    try {
      assertCardPlayerRules({ kind: "RED_CARD", playerId: "p1" });
      throw new Error("expected throw");
    } catch (error) {
      expect(error).toMatchObject({ code: "BAD_REQUEST", status: 400 });
    }
  });

  it("accepts a complete card", () => {
    expect(() =>
      assertCardPlayerRules({
        kind: "YELLOW_CARD",
        teamSide: "AWAY",
        playerId: "p1",
      }),
    ).not.toThrow();
  });
});

describe("isAssistChildVoidForbidden", () => {
  it("forbids voiding a child assist", () => {
    expect(isAssistChildVoidForbidden({ type: "ASSIST", parentEventId: "goal-1" })).toBe(true);
    expect(isAssistChildVoidForbidden({ type: "GOAL", parentEventId: null })).toBe(false);
    expect(isAssistChildVoidForbidden({ type: "ASSIST", parentEventId: null })).toBe(false);
  });
});
