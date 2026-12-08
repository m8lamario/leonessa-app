import { existsSync, readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

const SANDBOX_SLUG = "leonessa-cup-sandbox";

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
const previousSandboxMode = process.env.APP_SANDBOX_MODE;

type Fixture = {
  suffix: string;
  createdSandboxCompetition: boolean;
  schoolId?: string;
  sandboxCompetitionId?: string;
  sandboxUserId?: string;
  playerUserId?: string;
  teamIds: string[];
  playerId?: string;
  fantasyTeamId?: string;
  matchId?: string;
};

const fixture: Fixture = { suffix: "", createdSandboxCompetition: false, teamIds: [] };

describe.skipIf(!shouldRun)("recalculateSandbox transaction-aware snapshots", () => {
  beforeAll(async () => {
    process.env.APP_SANDBOX_MODE = "true";
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
    fixture.suffix = suffix;

    const school = await prisma.school.create({
      data: {
        name: `Recalc Snap ${suffix}`,
        shortName: `RS${suffix.slice(0, 10)}`,
      },
    });
    fixture.schoolId = school.id;

    const existingSandbox = await prisma.competition.findUnique({
      where: { slug: SANDBOX_SLUG },
      select: { id: true },
    });
    if (existingSandbox) {
      fixture.sandboxCompetitionId = existingSandbox.id;
      fixture.createdSandboxCompetition = false;
    } else {
      const created = await prisma.competition.create({
        data: {
          name: "Leonessa Cup Sandbox",
          slug: SANDBOX_SLUG,
          season: "2026",
          status: "ACTIVE",
          startDate: new Date("2026-01-01T00:00:00.000Z"),
          endDate: new Date("2026-12-31T00:00:00.000Z"),
        },
      });
      fixture.sandboxCompetitionId = created.id;
      fixture.createdSandboxCompetition = true;
    }

    const home = await prisma.team.create({
      data: {
        competitionId: fixture.sandboxCompetitionId,
        schoolId: school.id,
        name: `Snap Home ${suffix}`,
      },
    });
    const away = await prisma.team.create({
      data: {
        competitionId: fixture.sandboxCompetitionId,
        schoolId: school.id,
        name: `Snap Away ${suffix}`,
      },
    });
    fixture.teamIds = [home.id, away.id];

    const sandboxUser = await prisma.user.create({
      data: {
        email: `sandbox-snap-${suffix}@leonessacup.test`,
        name: "Sandbox",
        surname: "Snap",
      },
    });
    const playerUser = await prisma.user.create({
      data: {
        email: `sandbox-snap-player-${suffix}@leonessacup.test`,
        name: "Sandbox",
        surname: "Scorer",
      },
    });
    fixture.sandboxUserId = sandboxUser.id;
    fixture.playerUserId = playerUser.id;

    const scorer = await prisma.teamMember.create({
      data: {
        teamId: home.id,
        userId: playerUser.id,
        role: "PLAYER",
        fantasyRole: "ATTACCANTE",
        fantasyValue: 25,
      },
    });
    fixture.playerId = scorer.id;

    const fantasyTeam = await prisma.fantasyTeam.create({
      data: {
        userId: sandboxUser.id,
        name: `Snap XI ${suffix}`,
        totalPoints: 0,
        budgetLp: 500,
      },
    });
    fixture.fantasyTeamId = fantasyTeam.id;
    await prisma.fantasyTeamPlayer.create({
      data: {
        fantasyTeamId: fantasyTeam.id,
        playerId: scorer.id,
        role: "ATTACCANTE",
        status: "STARTER",
        isCaptain: true,
        purchaseCost: 25,
      },
    });

    const match = await prisma.match.create({
      data: {
        competitionId: fixture.sandboxCompetitionId,
        homeTeamId: home.id,
        awayTeamId: away.id,
        startAt: new Date("2099-12-15T15:00:00.000Z"),
        status: "FINISHED",
        homeScore: 1,
        awayScore: 0,
      },
    });
    fixture.matchId = match.id;
    await prisma.matchEvent.create({
      data: { matchId: match.id, type: "GOAL", minute: 12, playerId: scorer.id },
    });
  });

  afterAll(async () => {
    process.env.APP_SANDBOX_MODE = previousSandboxMode;
    const ids = fixture;
    try {
      if (ids.matchId) {
        await prisma.matchEvent.deleteMany({ where: { matchId: ids.matchId } });
        await prisma.fantasySubstitution.deleteMany({ where: { matchId: ids.matchId } });
        await prisma.fantasyProcessedMatch.deleteMany({ where: { matchId: ids.matchId } });
        await prisma.match.deleteMany({ where: { id: ids.matchId } });
      }
      if (ids.fantasyTeamId) {
        await prisma.fantasyTeamPlayer.deleteMany({ where: { fantasyTeamId: ids.fantasyTeamId } });
        await prisma.fantasyScore.deleteMany({ where: { fantasyTeamId: ids.fantasyTeamId } });
        await prisma.fantasyTeam.deleteMany({ where: { id: ids.fantasyTeamId } });
      }
      if (ids.playerId) {
        await prisma.fantasyPlayerStat.deleteMany({ where: { playerId: ids.playerId } });
        await prisma.fantasyPlayerValueHistory.deleteMany({ where: { playerId: ids.playerId } });
        await prisma.teamMember.deleteMany({ where: { id: ids.playerId } });
      }
      if (ids.teamIds.length) {
        await prisma.team.deleteMany({ where: { id: { in: ids.teamIds } } });
      }
      if (ids.createdSandboxCompetition && ids.sandboxCompetitionId) {
        await prisma.competition.deleteMany({ where: { id: ids.sandboxCompetitionId } });
      }
      const userIds = [ids.sandboxUserId, ids.playerUserId].filter(Boolean) as string[];
      if (userIds.length) await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      if (ids.schoolId) await prisma.school.deleteMany({ where: { id: ids.schoolId } });
    } finally {
      await prisma.$disconnect();
    }
  });

  it("returns AFTER that matches committed FantasyPlayerStat and stays idempotent", async () => {
    const { recalculateSandbox } = await import("./sandbox-recalc-service");
    const scorerId = fixture.playerId!;
    const matchId = fixture.matchId!;

    const first = await recalculateSandbox(matchId);
    const firstPersisted = await prisma.fantasyPlayerStat.findUniqueOrThrow({
      where: { playerId: scorerId },
      select: { totalPoints: true },
    });
    expect(first.after.playerPoints[scorerId]).toBe(firstPersisted.totalPoints);

    await prisma.matchEvent.create({
      data: { matchId, type: "ASSIST", minute: 13, playerId: scorerId },
    });

    const second = await recalculateSandbox(matchId);
    const secondPersisted = await prisma.fantasyPlayerStat.findUniqueOrThrow({
      where: { playerId: scorerId },
      select: { totalPoints: true },
    });

    expect(second.after.playerPoints[scorerId]).toBe(secondPersisted.totalPoints);
    expect(second.after.playerPoints[scorerId]).toBeGreaterThan(
      second.before.playerPoints[scorerId] ?? 0,
    );
    expect(second.after.playerPoints[scorerId]).toBeGreaterThan(
      first.after.playerPoints[scorerId] ?? 0,
    );

    const third = await recalculateSandbox(matchId);
    const thirdPersisted = await prisma.fantasyPlayerStat.findUniqueOrThrow({
      where: { playerId: scorerId },
      select: { totalPoints: true },
    });
    expect(third.after.playerPoints[scorerId]).toBe(thirdPersisted.totalPoints);
    expect(third.after.playerPoints[scorerId]).toBe(second.after.playerPoints[scorerId]);
    expect(third.before.playerPoints[scorerId]).toBe(second.after.playerPoints[scorerId]);
  }, 60_000);
});
