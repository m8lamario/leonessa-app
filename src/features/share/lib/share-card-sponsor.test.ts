import { describe, expect, it } from "vitest";

import type { PublishedSponsorDto } from "@/features/sponsors/lib/dto";

import type {
  FantaShareCardData,
  LevelShareCardData,
  MatchShareCardData,
  MvpShareCardData,
  TeamWeekShareCardData,
  WeekPlayerShareCardData,
} from "./share-card-domain";
import { attachShareCardSponsor, shareCardSponsorForKind } from "./share-card-sponsor";

const published: PublishedSponsorDto[] = [
  {
    placementId: "pl-1",
    partnerName: "Acme Sport",
    logoUrl: "https://res.cloudinary.com/leonessa/image/upload/v1/logo.png",
    websiteUrl: "https://acme.example",
    label: "Offerto da",
  },
  {
    placementId: "pl-2",
    partnerName: "Secondo",
    logoUrl: null,
    websiteUrl: null,
    label: "Con il supporto di",
  },
];

const match: MatchShareCardData = {
  kind: "match",
  homeTeam: "Liceo A",
  awayTeam: "Liceo B",
  homeScore: 2,
  awayScore: 1,
  competition: "Leonessa Cup",
  status: "FINISHED",
  startAt: "2026-06-15T18:00:00.000Z",
};

const mvp: MvpShareCardData = {
  kind: "mvp",
  homeTeam: "Calini",
  awayTeam: "Arnaldo",
  initials: "DG",
  jerseyNumber: 9,
  schoolShortName: "ARN",
  schoolPrimaryColor: "#f97316",
};

const weekPlayer: WeekPlayerShareCardData = {
  kind: "week-player",
  weekLabel: "Settimana 2–8 febbraio",
  initials: "MB",
  jerseyNumber: 10,
  schoolShortName: "CAL",
  schoolPrimaryColor: "#305cff",
};

const fanta: FantaShareCardData = {
  kind: "fanta",
  teamName: "Leonesse FC",
  totalPoints: 84,
  slots: [{ role: "Portiere", points: 12, isCaptain: false }],
};

const level: LevelShareCardData = {
  kind: "level",
  displayName: "Ada A",
  level: 4,
  levelName: "Tifosa",
};

const teamWeek: TeamWeekShareCardData = {
  kind: "team-week",
  weekLabel: "Settimana 2–8 febbraio",
  players: [
    {
      initials: "MB",
      jerseyNumber: 10,
      schoolShortName: "CAL",
      schoolPrimaryColor: "#305cff",
      role: "ATTACCANTE",
    },
  ],
};

describe("share card sponsor mapping", () => {
  it("maps the first published SHARE_CARD placement onto match, mvp and week-player", () => {
    const expected = {
      name: "Acme Sport",
      logoUrl: "https://res.cloudinary.com/leonessa/image/upload/v1/logo.png",
      label: "Offerto da",
    };
    expect(shareCardSponsorForKind("match", published)).toEqual(expected);
    expect(shareCardSponsorForKind("mvp", published)).toEqual(expected);
    expect(shareCardSponsorForKind("week-player", published)).toEqual(expected);
    const matchCard = attachShareCardSponsor(match, expected);
    const mvpCard = attachShareCardSponsor(mvp, expected);
    const weekCard = attachShareCardSponsor(weekPlayer, expected);
    expect(matchCard.kind === "match" && matchCard.sponsor).toEqual(expected);
    expect(mvpCard.kind === "mvp" && mvpCard.sponsor).toEqual(expected);
    expect(weekCard.kind === "week-player" && weekCard.sponsor).toEqual(expected);
  });

  it("does not attach a sponsor to fanta, level or team-week cards", () => {
    expect(shareCardSponsorForKind("fanta", published)).toBeNull();
    expect(shareCardSponsorForKind("level", published)).toBeNull();
    expect(shareCardSponsorForKind("team-week", published)).toBeNull();
    expect(attachShareCardSponsor(fanta, shareCardSponsorForKind("match", published))).toEqual(
      fanta,
    );
    expect(attachShareCardSponsor(level, shareCardSponsorForKind("match", published))).toEqual(
      level,
    );
    expect(attachShareCardSponsor(teamWeek, shareCardSponsorForKind("match", published))).toEqual(
      teamWeek,
    );
    expect("sponsor" in attachShareCardSponsor(fanta, { name: "X", logoUrl: null, label: "Offerto da" })).toBe(
      false,
    );
  });

  it("returns null when there is no published placement", () => {
    expect(shareCardSponsorForKind("match", [])).toBeNull();
    const empty = attachShareCardSponsor(match, null);
    expect(empty.kind === "match" && empty.sponsor).toBeNull();
  });
});
