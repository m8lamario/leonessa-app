import { describe, expect, it } from "vitest";

import { buildRewardEventCopy, shouldShowRewardEvent } from "./reward-event-copy";

describe("reward event copy", () => {
  it("combines XP and LP on a single toast", () => {
    expect(
      buildRewardEventCopy({
        kind: "XP_LP",
        xpDelta: 50,
        lpDelta: 20,
        levelFrom: null,
        levelTo: null,
        title: "Missione completata",
      }),
    ).toEqual({
      headline: "+50 XP       +20 LP",
      subtitle: "Missione completata",
    });
  });

  it("renders a level-up toast without duplicating the XP row", () => {
    expect(
      buildRewardEventCopy({
        kind: "LEVEL_UP",
        xpDelta: 0,
        lpDelta: 0,
        levelFrom: 12,
        levelTo: 13,
        title: "Nuovo livello raggiunto",
      }),
    ).toEqual({
      headline: "Livello 12 → 13",
      subtitle: "Nuovo livello raggiunto",
    });
  });

  it("skips empty XP/LP events so they cannot toast twice as blanks", () => {
    expect(
      shouldShowRewardEvent({
        kind: "XP_LP",
        xpDelta: 0,
        lpDelta: 0,
        levelFrom: null,
        levelTo: null,
        title: "noop",
      }),
    ).toBe(false);
    expect(
      shouldShowRewardEvent({
        kind: "LEVEL_UP",
        xpDelta: 0,
        lpDelta: 0,
        levelFrom: 1,
        levelTo: 2,
        title: "Livello",
      }),
    ).toBe(true);
  });
});
