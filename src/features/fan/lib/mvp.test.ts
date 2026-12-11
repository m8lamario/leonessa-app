import { describe, expect, it } from "vitest";

import { MVP_WINDOW_MS, mvpPollDecision, pickMvpWinner } from "./mvp";

describe("MVP tie-break", () => {
  it("uses votes, then eventPoints, goals, jersey number, playerId", () => {
    expect(
      pickMvpWinner([
        { playerId: "b", eventPoints: 100, goals: 1, jerseyNumber: 9, votes: 2 },
        { playerId: "a", eventPoints: 100, goals: 1, jerseyNumber: 7, votes: 2 },
      ]),
    ).toBe("a");
    expect(
      pickMvpWinner([
        { playerId: "b", eventPoints: 50, goals: 0, jerseyNumber: 1, votes: 3 },
        { playerId: "a", eventPoints: 200, goals: 2, jerseyNumber: 10, votes: 1 },
      ]),
    ).toBe("b");
  });

  it("opens with enough automatic candidates, otherwise waits for admin inside the 15 min window", () => {
    const finishedAt = new Date("2026-12-10T18:00:00.000Z");
    const inside = new Date(finishedAt.getTime() + 5 * 60 * 1000);
    const tooOld = new Date(finishedAt.getTime() + MVP_WINDOW_MS + 1);
    expect(mvpPollDecision({ candidateCount: 3, finishedAt, now: inside })).toBe("OPEN");
    expect(mvpPollDecision({ candidateCount: 1, finishedAt, now: inside })).toBe("AWAITING_ADMIN");
    expect(mvpPollDecision({ candidateCount: 3, finishedAt, now: tooOld })).toBe("SKIPPED");
    expect(mvpPollDecision({ candidateCount: 0, finishedAt, now: tooOld })).toBe("SKIPPED");
  });
});
