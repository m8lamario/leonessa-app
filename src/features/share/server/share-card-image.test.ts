import { createElement } from "react";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { ShareCardData } from "../lib/share-card-domain";
import { ShareCardImage } from "./share-card-image";
import { createShareCardImageResponse } from "./share-card-response";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const cards: ShareCardData[] = [
  {
    kind: "match",
    homeTeam: "Liceo A",
    awayTeam: "Liceo B",
    homeScore: 2,
    awayScore: 1,
    competition: "Leonessa Cup",
    status: "FINISHED",
    startAt: "2026-06-15T18:00:00.000Z",
  },
  {
    kind: "fanta",
    teamName: "Leonesse FC",
    totalPoints: 84,
    slots: [
      { role: "Portiere", points: 12, isCaptain: false },
      { role: "Attaccante", points: 22, isCaptain: true },
    ],
  },
  {
    kind: "level",
    displayName: "Ada A",
    level: 4,
    levelName: "Tifosa",
  },
  {
    kind: "week-player",
    weekLabel: "Settimana 2–8 febbraio",
    initials: "MB",
    jerseyNumber: 10,
    schoolShortName: "CAL",
    schoolPrimaryColor: "#305cff",
  },
  {
    kind: "mvp",
    homeTeam: "Calini",
    awayTeam: "Arnaldo",
    initials: "DG",
    jerseyNumber: 9,
    schoolShortName: "ARN",
    schoolPrimaryColor: "#f97316",
  },
  {
    kind: "team-week",
    weekLabel: "Settimana 2–8 febbraio",
    players: [
      { initials: "MB", jerseyNumber: 10, schoolShortName: "CAL", schoolPrimaryColor: "#305cff", role: "ATTACCANTE" },
      { initials: "DG", jerseyNumber: 9, schoolShortName: "ARN", schoolPrimaryColor: "#f97316", role: "DIFENSORE" },
    ],
  },
];

const sharpAvailable = await import("sharp")
  .then(() => true)
  .catch(() => false);

async function simulateNextImageOptimizerSharpLock() {
  const { default: sharp } = await import("sharp");
  sharp.block({ operation: ["VipsForeignLoad"] });
  sharp.unblock({
    operation: [
      "VipsForeignLoadHeif",
      "VipsForeignLoadJpeg",
      "VipsForeignLoadNsgif",
      "VipsForeignLoadPng",
      "VipsForeignLoadTiff",
      "VipsForeignLoadWebp",
    ],
  });
}

describe.skipIf(!sharpAvailable)("share card ImageResponse", () => {
  beforeAll(async () => {
    await simulateNextImageOptimizerSharpLock();
  });

  afterAll(async () => {
    try {
      const { default: sharp } = await import("sharp");
      sharp.unblock({ operation: ["VipsForeignLoadSvg"] });
    } catch {
      // ignore
    }
  });

  it("renders a real PNG for match, fanta, level, week and mvp cards", async () => {
    for (const data of cards) {
      const response = await createShareCardImageResponse(createElement(ShareCardImage, { data }));
      expect(response).toBeInstanceOf(Response);
      expect(response.headers.get("content-type")).toMatch(/image\/png/);
      const bytes = Buffer.from(await response.arrayBuffer());
      expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
      expect(bytes.byteLength).toBeGreaterThan(1000);
    }
  });

  it("renders match/mvp/week-player cards with sponsor logo, name-only footer, or no sponsor", async () => {
    const variants: ShareCardData[] = [
      {
        kind: "match",
        homeTeam: "Liceo A",
        awayTeam: "Liceo B",
        homeScore: 2,
        awayScore: 1,
        competition: "Leonessa Cup",
        status: "FINISHED",
        startAt: "2026-06-15T18:00:00.000Z",
        sponsor: { name: "Acme Sport", logoUrl: TINY_PNG, label: "Offerto da" },
      },
      {
        kind: "mvp",
        homeTeam: "Calini",
        awayTeam: "Arnaldo",
        initials: "DG",
        jerseyNumber: 9,
        schoolShortName: "ARN",
        schoolPrimaryColor: "#f97316",
        sponsor: { name: "Acme Sport", logoUrl: null, label: "Offerto da" },
      },
      {
        kind: "week-player",
        weekLabel: "Settimana 2–8 febbraio",
        initials: "MB",
        jerseyNumber: 10,
        schoolShortName: "CAL",
        schoolPrimaryColor: "#305cff",
        sponsor: null,
      },
    ];
    for (const data of variants) {
      const response = await createShareCardImageResponse(createElement(ShareCardImage, { data }));
      const bytes = Buffer.from(await response.arrayBuffer());
      expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
      expect(bytes.byteLength).toBeGreaterThan(1000);
    }
  });
});
