import { existsSync, readFileSync } from "node:fs";

import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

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

describe.skipIf(!shouldRun)("sandbox control center matchdays (postgres)", () => {
  const created = {
    userIds: [] as string[],
    matchdayIds: [] as string[],
    fantasyTeamIds: [] as string[],
  };

  afterAll(async () => {
    process.env.APP_SANDBOX_MODE = previousSandboxMode;
    try {
      if (created.fantasyTeamIds.length) {
        await prisma.fantasyScore.deleteMany({
          where: { fantasyTeamId: { in: created.fantasyTeamIds } },
        });
        await prisma.fantasyTeam.deleteMany({ where: { id: { in: created.fantasyTeamIds } } });
      }
      if (created.matchdayIds.length) {
        await prisma.fantasyMatchday.deleteMany({ where: { id: { in: created.matchdayIds } } });
      }
      if (created.userIds.length) {
        await prisma.user.deleteMany({ where: { id: { in: created.userIds } } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it("excludes production matchdays that have no sandbox score or selection", async () => {
    process.env.APP_SANDBOX_MODE = "true";
    const { getControlOverview, getMatchdays } = await import("./control-center-service");
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const productionRound = 20990101;
    const sandboxRound = 20990102;

    await prisma.fantasyMatchday.deleteMany({
      where: { round: { in: [productionRound, sandboxRound] } },
    });

    const production = await prisma.fantasyMatchday.create({
      data: { round: productionRound },
    });
    created.matchdayIds.push(production.id);

    const sandboxMatchday = await prisma.fantasyMatchday.create({
      data: { round: sandboxRound },
    });
    created.matchdayIds.push(sandboxMatchday.id);

    const sandboxUser = await prisma.user.create({
      data: {
        email: `sandbox-cc-${suffix}@leonessacup.test`,
        name: "Sandbox",
        surname: "CC",
      },
    });
    created.userIds.push(sandboxUser.id);
    const fantasyTeam = await prisma.fantasyTeam.create({
      data: {
        userId: sandboxUser.id,
        name: `CC XI ${suffix}`,
        totalPoints: 1,
        budgetLp: 400,
      },
    });
    created.fantasyTeamIds.push(fantasyTeam.id);
    await prisma.fantasyScore.create({
      data: {
        fantasyTeamId: fantasyTeam.id,
        matchdayId: sandboxMatchday.id,
        points: 4,
      },
    });

    const matchdays = await getMatchdays();
    const ids = new Set(matchdays.map((row) => row.id));
    expect(ids.has(production.id)).toBe(false);
    expect(ids.has(sandboxMatchday.id)).toBe(true);

    const overview = await getControlOverview();
    expect(overview.counts.matchdays).toBe(matchdays.length);
  });
});
