import { describe, expect, it } from "vitest";

import {
  publicMatchContainsStudentPii,
  shareCardContainsPlayerNames,
  type FantaShareCardData,
  type MatchShareCardData,
} from "./share-card-domain";

describe("share cards privacy", () => {
  it("fanta cards expose roles and points, never player name fields", () => {
    const data: FantaShareCardData = {
      kind: "fanta",
      teamName: "Leonesse FC",
      totalPoints: 84,
      slots: [
        { role: "Portiere", points: 12, isCaptain: false },
        { role: "Attaccante", points: 22, isCaptain: true },
      ],
    };
    expect(shareCardContainsPlayerNames(data)).toBe(false);
    expect(JSON.stringify(data)).not.toMatch(/Mario|Rossi|surname|playerName/i);
  });

  it("public match cards only carry teams, score and competition", () => {
    const data: MatchShareCardData = {
      kind: "match",
      homeTeam: "Liceo A",
      awayTeam: "Liceo B",
      homeScore: 2,
      awayScore: 1,
      competition: "Leonessa Cup",
      status: "FINISHED",
    };
    expect(publicMatchContainsStudentPii(data)).toBe(false);
    expect(data).toEqual(
      expect.not.objectContaining({
        surname: expect.anything(),
        email: expect.anything(),
        className: expect.anything(),
      }),
    );
  });
});
