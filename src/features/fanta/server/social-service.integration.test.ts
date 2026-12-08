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

describe.skipIf(!shouldRun)("fantasy social read path (postgres)", () => {
  const createdUserIds: string[] = [];

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.fantasyAchievement.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.fantasyTeam.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it("does not insert on GET and grants achievements idempotently on the write path", async () => {
    const { evaluateOwnerAchievementsSafely, getSocialDashboard, grantAchievement } =
      await import("./social-service");
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
    const user = await prisma.user.create({
      data: {
        email: `social-read-${suffix}@example.com`,
        name: "Social",
        surname: "Reader",
      },
    });
    createdUserIds.push(user.id);
    await prisma.fantasyTeam.create({
      data: {
        userId: user.id,
        name: `Social XI ${suffix}`,
        totalPoints: 10_000,
        budgetLp: 500,
      },
    });

    const beforeAchievements = await prisma.fantasyAchievement.count({
      where: { userId: user.id },
    });
    const beforeActivity = await prisma.fantasyActivity.count();

    await getSocialDashboard(user.id);

    expect(await prisma.fantasyAchievement.count({ where: { userId: user.id } })).toBe(
      beforeAchievements,
    );
    expect(await prisma.fantasyActivity.count()).toBe(beforeActivity);

    await grantAchievement(user.id, "FOUNDER");
    await grantAchievement(user.id, "FOUNDER");
    expect(await prisma.fantasyAchievement.count({ where: { userId: user.id } })).toBe(
      beforeAchievements + 1,
    );

    await evaluateOwnerAchievementsSafely(user.id);
    const afterEval = await prisma.fantasyAchievement.count({ where: { userId: user.id } });
    expect(afterEval).toBeGreaterThan(beforeAchievements);
    await evaluateOwnerAchievementsSafely(user.id);
    expect(await prisma.fantasyAchievement.count({ where: { userId: user.id } })).toBe(afterEval);
    expect(await prisma.fantasyActivity.count()).toBe(beforeActivity);
  });
});
