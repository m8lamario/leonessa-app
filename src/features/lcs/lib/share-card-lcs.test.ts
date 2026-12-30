import { afterEach, describe, expect, it } from "vitest";

import { shareCardContainsPlayerNames, type WeekPlayerShareCardData } from "@/features/share/lib/share-card-domain";
import { attachShareCardSponsor } from "@/features/share/lib/share-card-sponsor";

const card: WeekPlayerShareCardData = {
  kind: "week-player",
  weekLabel: "Settimana 2–8 febbraio",
  initials: "AB",
  jerseyNumber: 10,
  schoolShortName: "CAL",
  schoolPrimaryColor: "#305cff",
};

afterEach(() => {
  delete process.env.LCS_ROSTER_S2S_ENABLED;
});

describe("share cards with LCS roster flag", () => {
  it("keeps existing behaviour when the flag is off", () => {
    delete process.env.LCS_ROSTER_S2S_ENABLED;
    expect(shareCardContainsPlayerNames(card)).toBe(false);
    expect(
      shareCardContainsPlayerNames({ ...card, displayLabel: "Anna B." }),
    ).toBe(false);
  });

  it("treats displayLabel as a player name when the flag is on, and drops the sponsor footer", () => {
    process.env.LCS_ROSTER_S2S_ENABLED = "true";
    expect(shareCardContainsPlayerNames(card)).toBe(false);
    expect(
      shareCardContainsPlayerNames({ ...card, displayLabel: "Anna B." }),
    ).toBe(true);
    const withSponsor = attachShareCardSponsor(
      { ...card, displayLabel: "Anna B." },
      { name: "Acme", logoUrl: null, label: "Offerto da" },
    );
    expect("sponsor" in withSponsor && withSponsor.kind === "week-player" && withSponsor.sponsor).toBeNull();
  });
});
