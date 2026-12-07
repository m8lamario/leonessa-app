import { existsSync, readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { getLatestValueHistoryOldValues } from "./latest-value-history";

function loadEnvFiles() {
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}

loadEnvFiles();

function isAllowedIsolationDatabaseUrl(databaseUrl: string | undefined): boolean {
  if (!databaseUrl) return false;
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    if (host !== "localhost" && host !== "127.0.0.1") return false;
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, "").split("/")[0] ?? "");
    return Boolean(process.env.CI) || dbName.toLowerCase().includes("test");
  } catch {
    return false;
  }
}

const shouldRun = isAllowedIsolationDatabaseUrl(process.env.DATABASE_URL);
const prisma = new PrismaClient();

type Fixture = {
  schoolId?: string;
  competitionId?: string;
  teamId?: string;
  userIds: string[];
  withHistoryPlayerId?: string;
  withoutHistoryPlayerId?: string;
};

const fixture: Fixture = { userIds: [] };

describe("getLatestValueHistoryOldValues", () => {
  it("returns an empty map when playerIds is empty", async () => {
    await expect(getLatestValueHistoryOldValues([])).resolves.toEqual(new Map());
  });
});

describe.skipIf(!shouldRun)("getLatestValueHistoryOldValues (postgres)", () => {
  beforeAll(async () => {
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
    const school = await prisma.school.create({
      data: {
        name: `Value History ${suffix}`,
        shortName: `VH${suffix.slice(0, 10)}`,
      },
    });
    fixture.schoolId = school.id;

    const competition = await prisma.competition.create({
      data: {
        name: `Value History Cup ${suffix}`,
        slug: `vh-${suffix}`,
        season: "2026",
        status: "ACTIVE",
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2026-12-31T00:00:00.000Z"),
      },
    });
    fixture.competitionId = competition.id;

    const team = await prisma.team.create({
      data: {
        competitionId: competition.id,
        schoolId: school.id,
        name: `VH Team ${suffix}`,
      },
    });
    fixture.teamId = team.id;

    const withHistoryUser = await prisma.user.create({
      data: { email: `vh-hist-${suffix}@example.com`, name: "Hist", surname: "Player" },
    });
    const withoutHistoryUser = await prisma.user.create({
      data: { email: `vh-none-${suffix}@example.com`, name: "None", surname: "Player" },
    });
    fixture.userIds = [withHistoryUser.id, withoutHistoryUser.id];

    const withHistory = await prisma.teamMember.create({
      data: {
        teamId: team.id,
        userId: withHistoryUser.id,
        role: "PLAYER",
        fantasyRole: "ATTACCANTE",
        fantasyValue: 45,
      },
    });
    const withoutHistory = await prisma.teamMember.create({
      data: {
        teamId: team.id,
        userId: withoutHistoryUser.id,
        role: "PLAYER",
        fantasyRole: "CENTROCAMPISTA",
        fantasyValue: 25,
      },
    });
    fixture.withHistoryPlayerId = withHistory.id;
    fixture.withoutHistoryPlayerId = withoutHistory.id;

    await prisma.fantasyPlayerValueHistory.createMany({
      data: [
        {
          playerId: withHistory.id,
          oldValue: 10,
          newValue: 20,
          createdAt: new Date("2024-01-01T00:00:00.000Z"),
        },
        {
          playerId: withHistory.id,
          oldValue: 20,
          newValue: 30,
          createdAt: new Date("2024-06-01T00:00:00.000Z"),
        },
        {
          playerId: withHistory.id,
          oldValue: 40,
          newValue: 45,
          createdAt: new Date("2025-01-01T00:00:00.000Z"),
        },
      ],
    });
  }, 60_000);

  afterAll(async () => {
    try {
      if (fixture.withHistoryPlayerId) {
        await prisma.fantasyPlayerValueHistory.deleteMany({
          where: { playerId: fixture.withHistoryPlayerId },
        });
      }
      const playerIds = [fixture.withHistoryPlayerId, fixture.withoutHistoryPlayerId].filter(
        (id): id is string => Boolean(id),
      );
      if (playerIds.length > 0) {
        await prisma.teamMember.deleteMany({ where: { id: { in: playerIds } } });
      }
      if (fixture.teamId) {
        await prisma.team.deleteMany({ where: { id: fixture.teamId } });
      }
      if (fixture.competitionId) {
        await prisma.competition.deleteMany({ where: { id: fixture.competitionId } });
      }
      if (fixture.schoolId) {
        await prisma.school.deleteMany({ where: { id: fixture.schoolId } });
      }
      if (fixture.userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: fixture.userIds } } });
      }
    } finally {
      await prisma.$disconnect();
    }
  }, 60_000);

  it("returns the oldValue of the newest history row and omits players with no history", async () => {
    const result = await getLatestValueHistoryOldValues([
      fixture.withHistoryPlayerId!,
      fixture.withoutHistoryPlayerId!,
    ]);

    expect(result.size).toBe(1);
    expect(result.get(fixture.withHistoryPlayerId!)).toBe(40);
    expect(result.has(fixture.withoutHistoryPlayerId!)).toBe(false);
  });
});
