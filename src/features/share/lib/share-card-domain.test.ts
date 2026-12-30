import { describe, expect, it } from "vitest";

import {
  formatMatchShareKickoff,
  matchShareHeadline,
  matchShareMetaDescription,
  matchSharePageNote,
  matchShareShowsScore,
  matchShareStatusLabel,
  publicMatchContainsStudentPii,
  shareCardContainsPlayerNames,
  shareCardPublicHeadline,
  shareCardPublicRosterLabel,
  teamWeekShareResolvedNames,
  type FantaShareCardData,
  type MatchShareCardData,
} from "./share-card-domain";

const kickoff = "2026-06-15T18:00:00.000Z";

function match(overrides: Partial<MatchShareCardData> = {}): MatchShareCardData {
  return {
    kind: "match",
    homeTeam: "Liceo A",
    awayTeam: "Liceo B",
    homeScore: 0,
    awayScore: 0,
    competition: "Leonessa Cup",
    status: "SCHEDULED",
    startAt: kickoff,
    ...overrides,
  };
}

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

  it("rejects player-name keys even when a sponsor credit is present", () => {
    expect(
      shareCardContainsPlayerNames({
        kind: "match",
        homeTeam: "Liceo A",
        awayTeam: "Liceo B",
        homeScore: 1,
        awayScore: 0,
        competition: "Leonessa Cup",
        status: "FINISHED",
        startAt: kickoff,
        sponsor: { name: "Acme Sport", logoUrl: null, label: "Offerto da" },
        playerName: "Mario Rossi",
      } as MatchShareCardData),
    ).toBe(true);
    expect(
      shareCardContainsPlayerNames({
        kind: "mvp",
        homeTeam: "Calini",
        awayTeam: "Arnaldo",
        initials: "DG",
        jerseyNumber: 9,
        schoolShortName: "ARN",
        schoolPrimaryColor: "#f97316",
        sponsor: { name: "Acme Sport", logoUrl: null, label: "Offerto da" },
        firstName: "Diego",
      } as never),
    ).toBe(true);
  });

  it("accepts sponsor.name on match/mvp/week-player cards without treating it as a player name", () => {
    expect(
      shareCardContainsPlayerNames({
        kind: "match",
        homeTeam: "Liceo A",
        awayTeam: "Liceo B",
        homeScore: 1,
        awayScore: 0,
        competition: "Leonessa Cup",
        status: "FINISHED",
        startAt: kickoff,
        sponsor: { name: "Acme Sport", logoUrl: null, label: "Offerto da" },
      }),
    ).toBe(false);
    expect(
      shareCardContainsPlayerNames({
        kind: "week-player",
        weekLabel: "Settimana 2–8 febbraio",
        initials: "MB",
        jerseyNumber: 10,
        schoolShortName: "CAL",
        schoolPrimaryColor: "#305cff",
        sponsor: {
          name: "Partner Nome",
          logoUrl: "https://res.cloudinary.com/leonessa/image/upload/logo.png",
          label: "Offerto da",
        },
      }),
    ).toBe(false);
    expect(
      shareCardContainsPlayerNames({
        kind: "mvp",
        homeTeam: "Calini",
        awayTeam: "Arnaldo",
        initials: "DG",
        jerseyNumber: 9,
        schoolShortName: "ARN",
        schoolPrimaryColor: "#f97316",
        sponsor: { name: "Acme Sport", logoUrl: null, label: "Offerto da" },
      }),
    ).toBe(false);
  });

  it("week and mvp public cards never include name or photo fields", () => {
    expect(
      shareCardContainsPlayerNames({
        kind: "week-player",
        weekLabel: "Settimana 2–8 febbraio",
        initials: "MB",
        jerseyNumber: 10,
        schoolShortName: "CAL",
        schoolPrimaryColor: "#305cff",
      }),
    ).toBe(false);
    expect(
      shareCardContainsPlayerNames({
        kind: "mvp",
        homeTeam: "Calini",
        awayTeam: "Arnaldo",
        initials: "DG",
        jerseyNumber: 9,
        schoolShortName: "ARN",
        schoolPrimaryColor: "#f97316",
      }),
    ).toBe(false);
    expect(
      shareCardContainsPlayerNames({
        kind: "team-week",
        weekLabel: "Settimana 2–8 febbraio",
        players: [
          {
            initials: "MB",
            jerseyNumber: 10,
            schoolShortName: "CAL",
            schoolPrimaryColor: "#305cff",
            role: "CEN",
          },
        ],
      }),
    ).toBe(false);
  });

  it("public match cards only carry teams, score, competition and kickoff", () => {
    const data = match({ status: "FINISHED", homeScore: 2, awayScore: 1 });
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

describe("public share page player labels", () => {
  it("prefers displayLabel and falls back to initials", () => {
    expect(shareCardPublicHeadline({ initials: "AB", displayLabel: "Anna B." })).toBe("Anna B.");
    expect(shareCardPublicHeadline({ initials: "AB" })).toBe("AB");
    expect(shareCardPublicRosterLabel({ initials: "AB", jerseyNumber: 10 })).toBe("AB #10");
    expect(
      shareCardPublicRosterLabel({ initials: "AB", jerseyNumber: 10, displayLabel: "Anna B." }),
    ).toBe("Anna B.");
  });

  it("lists team-week displayLabel names only when at least one is present", () => {
    expect(
      teamWeekShareResolvedNames([
        { initials: "AB", jerseyNumber: 10, schoolShortName: "CAL", schoolPrimaryColor: null, role: "ATTACCANTE" },
      ]),
    ).toEqual([]);
    expect(
      teamWeekShareResolvedNames([
        {
          initials: "AB",
          jerseyNumber: 10,
          schoolShortName: "CAL",
          schoolPrimaryColor: null,
          role: "ATTACCANTE",
          displayLabel: "Anna B.",
        },
        { initials: "LC", jerseyNumber: 7, schoolShortName: "ARN", schoolPrimaryColor: null, role: "DIFENSORE" },
      ]),
    ).toEqual(["Anna B."]);
  });
});

describe("match share copy by status", () => {
  it("uses In programma and Rome kickoff for SCHEDULED, without a 0-0 official result", () => {
    const data = match();
    expect(matchShareShowsScore(data.status)).toBe(false);
    expect(matchShareStatusLabel(data.status)).toBe("In programma");
    expect(matchShareHeadline(data)).toBe("Liceo A – Liceo B");
    expect(matchSharePageNote(data)).toBe(`In programma · ${formatMatchShareKickoff(kickoff)}`);
    expect(matchShareMetaDescription(data)).toContain("In programma");
    expect(matchShareMetaDescription(data)).not.toMatch(/risultato ufficiale/i);
    expect(matchSharePageNote(data)).not.toMatch(/0–0|0-0/);
    expect(formatMatchShareKickoff(kickoff)).toMatch(/20:00/);
  });

  it("uses In corso and the live score for LIVE", () => {
    const data = match({ status: "LIVE", homeScore: 1, awayScore: 0 });
    expect(matchShareShowsScore(data.status)).toBe(true);
    expect(matchShareStatusLabel(data.status)).toBe("In corso");
    expect(matchShareHeadline(data)).toBe("Liceo A 1–0 Liceo B");
    expect(matchSharePageNote(data)).toBe("In corso");
    expect(matchShareMetaDescription(data)).toBe("In corso 1–0 · Leonessa Cup");
  });

  it("uses Risultato ufficiale only when FINISHED", () => {
    const data = match({ status: "FINISHED", homeScore: 2, awayScore: 1 });
    expect(matchShareStatusLabel(data.status)).toBe("Risultato ufficiale");
    expect(matchSharePageNote(data)).toBe("Risultato ufficiale");
    expect(matchShareMetaDescription(data)).toBe("Risultato ufficiale 2–1 · Leonessa Cup");
  });

  it("uses Annullata for CANCELLED", () => {
    const data = match({ status: "CANCELLED" });
    expect(matchShareShowsScore(data.status)).toBe(false);
    expect(matchShareStatusLabel(data.status)).toBe("Annullata");
    expect(matchShareHeadline(data)).toBe("Liceo A – Liceo B");
    expect(matchSharePageNote(data)).toBe("Annullata");
    expect(matchShareMetaDescription(data)).not.toMatch(/risultato ufficiale|0–0/i);
  });
});
