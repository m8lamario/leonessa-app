import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppError } from "@/utils/errors";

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

const ready = isAllowedIsolationDatabaseUrl(process.env.DATABASE_URL);
const prisma = new PrismaClient();
const suffix = randomUUID().slice(0, 8);

const {
  lockPredictionsAtKickoff,
  settlePredictionsForMatch,
  submitMatchPrediction,
} = await import("@/features/predictions/server/prediction-service");
const { getPredictionLeaderboard } = await import(
  "@/features/predictions/server/leaderboard-service"
);
const { claimDailyCheckIn, awardDailyChallengeInTransaction } = await import(
  "@/features/challenges/server/daily-challenge-service"
);
const { getFantaShareCard, getPublicMatchShare } = await import(
  "@/features/share/server/share-card-service"
);
const { shareCardContainsPlayerNames, publicMatchContainsStudentPii } = await import(
  "@/features/share/lib/share-card-domain"
);

type Ids = {
  schoolA: string;
  schoolB: string;
  competitionId: string;
  homeTeamId: string;
  awayTeamId: string;
  userA: string;
  userB: string;
  userC: string;
  sandboxUser: string;
};

const ids: Partial<Ids> = {};

async function cleanup() {
  const userIds = [ids.userA, ids.userB, ids.userC, ids.sandboxUser].filter(Boolean) as string[];
  if (userIds.length) {
    await prisma.dailyChallengeClaim.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.matchPrediction.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.rewardEvent.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.pointTransaction.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userLPBalance.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userXPBalance.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userFollow.deleteMany({
      where: { OR: [{ followerId: { in: userIds } }, { followingId: { in: userIds } }] },
    });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.fantasyTeam.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  if (ids.homeTeamId || ids.awayTeamId) {
    await prisma.match.deleteMany({
      where: { OR: [{ homeTeamId: ids.homeTeamId }, { awayTeamId: ids.awayTeamId }] },
    });
    await prisma.team.deleteMany({
      where: { id: { in: [ids.homeTeamId, ids.awayTeamId].filter(Boolean) as string[] } },
    });
  }
  if (ids.schoolA) await prisma.school.deleteMany({ where: { id: ids.schoolA } });
  if (ids.schoolB) await prisma.school.deleteMany({ where: { id: ids.schoolB } });
}

async function createMatch(startAt: Date, status: "SCHEDULED" | "LIVE" | "FINISHED" = "SCHEDULED") {
  return prisma.match.create({
    data: {
      competitionId: ids.competitionId!,
      homeTeamId: ids.homeTeamId!,
      awayTeamId: ids.awayTeamId!,
      startAt,
      status,
      venue: "Campo test",
      homeScore: status === "FINISHED" ? 1 : 0,
      awayScore: status === "FINISHED" ? 0 : 0,
    },
  });
}

describe.skipIf(!ready)("fan gioco (postgres)", () => {
  beforeAll(async () => {
    await cleanup();
    const cup =
      (await prisma.competition.findUnique({ where: { slug: "leonessa-cup" } })) ??
      (await prisma.competition.create({
        data: {
          name: `Leonessa Cup ${suffix}`,
          slug: "leonessa-cup",
          season: "2026",
          startDate: new Date("2026-01-01"),
          endDate: new Date("2026-12-31"),
        },
      }));
    ids.competitionId = cup.id;
    const schoolA = await prisma.school.create({
      data: { name: `Scuola A ${suffix}`, shortName: `A${suffix.slice(0, 5)}` },
    });
    const schoolB = await prisma.school.create({
      data: { name: `Scuola B ${suffix}`, shortName: `B${suffix.slice(0, 5)}` },
    });
    ids.schoolA = schoolA.id;
    ids.schoolB = schoolB.id;
    const home = await prisma.team.create({
      data: { name: `Home ${suffix}`, schoolId: schoolA.id, competitionId: cup.id },
    });
    const away = await prisma.team.create({
      data: { name: `Away ${suffix}`, schoolId: schoolB.id, competitionId: cup.id },
    });
    ids.homeTeamId = home.id;
    ids.awayTeamId = away.id;
    const userA = await prisma.user.create({
      data: { email: `a-${suffix}@leonessa.test`, name: "Ada", surname: "A", schoolId: schoolA.id },
    });
    const userB = await prisma.user.create({
      data: { email: `b-${suffix}@leonessa.test`, name: "Bruno", surname: "B", schoolId: schoolA.id },
    });
    const userC = await prisma.user.create({
      data: { email: `c-${suffix}@leonessa.test`, name: "Carlo", surname: "C", schoolId: schoolB.id },
    });
    const sandboxUser = await prisma.user.create({
      data: {
        email: `sandbox-${suffix}@leonessacup.test`,
        name: "Sandbox",
        surname: "User",
        schoolId: schoolA.id,
      },
    });
    ids.userA = userA.id;
    ids.userB = userB.id;
    ids.userC = userC.id;
    ids.sandboxUser = sandboxUser.id;
    await prisma.userLPBalance.create({ data: { userId: userA.id, balance: 20, lifetimeEarned: 20 } });
  });

  afterAll(async () => {
    await cleanup();
    await prisma.economyRewardConfig.deleteMany({
      where: { key: { in: ["daily.checkin", "daily.prediction"] } },
    });
    await prisma.$disconnect();
  });

  it("rejects a submit at exact startAt with 409 CUTOFF_PASSED", async () => {
    const startAt = new Date("2026-06-15T18:00:00.000Z");
    const match = await createMatch(startAt);
    await expect(
      submitMatchPrediction({
        userId: ids.userA!,
        matchId: match.id,
        choice: "HOME",
        now: startAt,
      }),
    ).rejects.toMatchObject({ code: "CUTOFF_PASSED", status: 409 });
  });

  it("does not reopen a LOCKED prediction on concurrent upsert", async () => {
    const startAt = new Date("2026-06-16T18:00:00.000Z");
    const match = await createMatch(startAt);
    await submitMatchPrediction({
      userId: ids.userA!,
      matchId: match.id,
      choice: "HOME",
      now: new Date("2026-06-16T17:00:00.000Z"),
    });
    await prisma.match.update({ where: { id: match.id }, data: { startAt: new Date("2026-06-16T17:00:00.000Z") } });
    const locked = await lockPredictionsAtKickoff(new Date("2026-06-16T17:00:00.000Z"));
    expect(locked.locked).toBeGreaterThanOrEqual(1);

    const results = await Promise.allSettled([
      submitMatchPrediction({
        userId: ids.userA!,
        matchId: match.id,
        choice: "AWAY",
        now: new Date("2026-06-16T17:00:00.000Z"),
      }),
      submitMatchPrediction({
        userId: ids.userA!,
        matchId: match.id,
        choice: "AWAY",
        now: new Date("2026-06-16T17:00:00.000Z"),
      }),
    ]);
    expect(results.every((result) => result.status === "rejected")).toBe(true);
    const row = await prisma.matchPrediction.findUnique({
      where: { userId_matchId: { userId: ids.userA!, matchId: match.id } },
    });
    expect(row?.status).toBe("LOCKED");
    expect(row?.choice).toBe("HOME");
  });

  it("does not allow modifying a LOCKED prediction", async () => {
    const match = await createMatch(new Date("2026-06-17T18:00:00.000Z"));
    await submitMatchPrediction({
      userId: ids.userB!,
      matchId: match.id,
      choice: "HOME",
      now: new Date("2026-06-17T10:00:00.000Z"),
    });
    await prisma.matchPrediction.updateMany({
      where: { userId: ids.userB!, matchId: match.id },
      data: { status: "LOCKED", lockedAt: new Date() },
    });
    await expect(
      submitMatchPrediction({
        userId: ids.userB!,
        matchId: match.id,
        choice: "AWAY",
        now: new Date("2026-06-17T10:30:00.000Z"),
      }),
    ).rejects.toMatchObject({ code: "CUTOFF_PASSED", status: 409 });
  });

  it("voids a draw without ledger movement", async () => {
    const match = await createMatch(new Date("2026-06-18T18:00:00.000Z"));
    await submitMatchPrediction({
      userId: ids.userA!,
      matchId: match.id,
      choice: "HOME",
      now: new Date("2026-06-18T10:00:00.000Z"),
    });
    const before = await prisma.pointTransaction.count({ where: { userId: ids.userA! } });
    await prisma.match.update({
      where: { id: match.id },
      data: { status: "FINISHED", homeScore: 1, awayScore: 1 },
    });
    await settlePredictionsForMatch(match.id);
    const row = await prisma.matchPrediction.findUnique({
      where: { userId_matchId: { userId: ids.userA!, matchId: match.id } },
    });
    expect(row?.status).toBe("VOID");
    expect(row?.rewardAmount).toBe(0);
    expect(row?.pointTransactionId).toBeNull();
    expect(await prisma.pointTransaction.count({ where: { userId: ids.userA! } })).toBe(before);
  });

  it("keeps +5 / -5 LP for correct and wrong wins", async () => {
    const correctMatch = await createMatch(new Date("2026-06-19T18:00:00.000Z"));
    await submitMatchPrediction({
      userId: ids.userA!,
      matchId: correctMatch.id,
      choice: "HOME",
      now: new Date("2026-06-19T10:00:00.000Z"),
    });
    await prisma.match.update({
      where: { id: correctMatch.id },
      data: { status: "FINISHED", homeScore: 2, awayScore: 0 },
    });
    await settlePredictionsForMatch(correctMatch.id);
    const correct = await prisma.matchPrediction.findUnique({
      where: { userId_matchId: { userId: ids.userA!, matchId: correctMatch.id } },
    });
    expect(correct?.status).toBe("SETTLED_CORRECT");
    expect(correct?.rewardAmount).toBe(5);

    const wrongMatch = await createMatch(new Date("2026-06-20T18:00:00.000Z"));
    await submitMatchPrediction({
      userId: ids.userA!,
      matchId: wrongMatch.id,
      choice: "AWAY",
      now: new Date("2026-06-20T10:00:00.000Z"),
    });
    await prisma.match.update({
      where: { id: wrongMatch.id },
      data: { status: "FINISHED", homeScore: 2, awayScore: 0 },
    });
    await settlePredictionsForMatch(wrongMatch.id);
    const wrong = await prisma.matchPrediction.findUnique({
      where: { userId_matchId: { userId: ids.userA!, matchId: wrongMatch.id } },
    });
    expect(wrong?.status).toBe("SETTLED_WRONG");
    expect(wrong?.rewardAmount).toBe(-5);
  });

  it("returns 429 after 30 prediction updates in an hour", async () => {
    const now = new Date("2026-06-21T12:00:00.000Z");
    const extraMatches = await Promise.all(
      Array.from({ length: 30 }, (_, index) =>
        createMatch(new Date(now.getTime() + (index + 2) * 3600_000)),
      ),
    );
    await prisma.matchPrediction.createMany({
      data: extraMatches.map((match) => ({
        userId: ids.userC!,
        matchId: match.id,
        choice: "HOME",
        status: "OPEN",
        chosenAt: now,
        updatedAt: now,
      })),
    });
    const next = await createMatch(new Date(now.getTime() + 40 * 3600_000));
    await expect(
      submitMatchPrediction({
        userId: ids.userC!,
        matchId: next.id,
        choice: "HOME",
        now,
      }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED", status: 429 });
  });

  it("filters friends and school leaderboards", async () => {
    const scored = await createMatch(new Date("2026-05-01T18:00:00.000Z"), "FINISHED");
    await prisma.matchPrediction.createMany({
      data: [ids.userA!, ids.userB!, ids.userC!].map((userId) => ({
        userId,
        matchId: scored.id,
        choice: "HOME" as const,
        status: "SETTLED_CORRECT" as const,
        chosenAt: new Date("2026-05-01T10:00:00.000Z"),
        settledAt: new Date("2026-05-01T20:00:00.000Z"),
      })),
    });
    await prisma.userFollow.create({
      data: { followerId: ids.userA!, followingId: ids.userB! },
    });
    const friends = await getPredictionLeaderboard({ userId: ids.userA!, scope: "friends" });
    const friendIds = friends.entries.map((entry) => entry.id);
    expect(friendIds).toContain(ids.userA);
    expect(friendIds).toContain(ids.userB);
    expect(friendIds).not.toContain(ids.userC);
    expect(friends.emptyReason).toBe("none");

    const school = await getPredictionLeaderboard({ userId: ids.userA!, scope: "school" });
    expect(school.entries.map((entry) => entry.id)).toEqual(
      expect.arrayContaining([ids.userA, ids.userB]),
    );
    expect(school.entries.every((entry) => entry.id !== ids.userC)).toBe(true);
  });

  it("pays check-in once per day and ignores a disabled key", async () => {
    await prisma.economyRewardConfig.deleteMany({ where: { key: "daily.checkin" } });
    const disabled = await claimDailyCheckIn({
      userId: ids.userA!,
      now: new Date("2026-06-22T10:00:00.000Z"),
    });
    expect(disabled.applied).toBe(false);
    expect(disabled.skippedReason).toBe("disabled");

    await prisma.economyRewardConfig.create({
      data: {
        key: "daily.checkin",
        title: "Check-in",
        description: "test",
        category: "daily",
        rewardXp: 0,
        rewardLp: 5,
        enabled: true,
      },
    });
    const first = await claimDailyCheckIn({
      userId: ids.userA!,
      now: new Date("2026-06-22T10:00:00.000Z"),
    });
    const second = await claimDailyCheckIn({
      userId: ids.userA!,
      now: new Date("2026-06-22T11:00:00.000Z"),
    });
    expect(first.applied).toBe(true);
    expect(second.applied).toBe(false);
    const txCount = await prisma.pointTransaction.count({
      where: { userId: ids.userA!, sourceType: "DAILY_LOGIN", reason: { contains: "Check-in" } },
    });
    expect(txCount).toBe(1);
  });

  it("cuts the daily cap and writes an AuditLog", async () => {
    const day = new Date("2026-06-23T10:00:00.000Z");
    await prisma.rewardEvent.create({
      data: {
        userId: ids.userB!,
        kind: "XP_LP",
        xpDelta: 0,
        lpDelta: 15,
        title: "pre-cap",
        sourceKey: "daily.checkin",
        idempotencyKey: `pre-cap-${suffix}`,
        createdAt: day,
      },
    });
    await prisma.economyRewardConfig.deleteMany({ where: { key: "daily.checkin" } });
    await prisma.economyRewardConfig.create({
      data: {
        key: "daily.checkin",
        title: "Check-in",
        description: "test",
        category: "daily",
        rewardXp: 0,
        rewardLp: 5,
        enabled: true,
      },
    });
    const result = await claimDailyCheckIn({ userId: ids.userB!, now: day });
    expect(result.applied).toBe(false);
    expect(result.truncated).toBe(true);
    const audit = await prisma.auditLog.findFirst({
      where: { actorId: ids.userB!, entityType: "DailyChallengeClaim" },
    });
    expect(audit).toBeTruthy();
    expect(JSON.stringify(audit?.metadata)).toContain("daily-cap");
  });

  it("awards the prediction challenge only on the first pronostico of the day", async () => {
    await prisma.economyRewardConfig.deleteMany({ where: { key: "daily.prediction" } });
    await prisma.economyRewardConfig.create({
      data: {
        key: "daily.prediction",
        title: "Pronostico del giorno",
        description: "test",
        category: "daily",
        rewardXp: 10,
        rewardLp: 0,
        enabled: true,
      },
    });
    const now = new Date("2026-06-24T10:00:00.000Z");
    const firstMatch = await createMatch(new Date("2026-06-24T18:00:00.000Z"));
    const secondMatch = await createMatch(new Date("2026-06-24T20:00:00.000Z"));
    const first = await submitMatchPrediction({
      userId: ids.userB!,
      matchId: firstMatch.id,
      choice: "HOME",
      now,
    });
    const second = await submitMatchPrediction({
      userId: ids.userB!,
      matchId: secondMatch.id,
      choice: "AWAY",
      now,
    });
    expect(first.dailyChallenge.applied).toBe(true);
    expect(second.dailyChallenge.applied).toBe(false);
    expect(
      await prisma.dailyChallengeClaim.count({
        where: { userId: ids.userB!, slug: "prediction" },
      }),
    ).toBe(1);
  });

  it("builds a fanta card without player names and a public match card without student PII", async () => {
    const team = await prisma.fantasyTeam.create({
      data: { userId: ids.userA!, name: `Rosa ${suffix}`, totalPoints: 12 },
    });
    const card = await getFantaShareCard(ids.userA!, team.id);
    expect(shareCardContainsPlayerNames(card)).toBe(false);
    expect(JSON.stringify(card)).not.toMatch(/"name"|"surname"|"playerName"|"fullName"/);

    const match = await createMatch(new Date("2026-06-25T18:00:00.000Z"), "FINISHED");
    const publicCard = await getPublicMatchShare(match.id);
    expect(publicCard).toBeTruthy();
    expect(publicMatchContainsStudentPii(publicCard!)).toBe(false);
  });

  it("does not award daily challenges to sandbox users", async () => {
    const result = await prisma.$transaction((tx) =>
      awardDailyChallengeInTransaction(tx, {
        userId: ids.sandboxUser!,
        slug: "checkin",
        now: new Date("2026-06-26T10:00:00.000Z"),
      }),
    );
    expect(result.applied).toBe(false);
    expect(result.skippedReason).toBe("sandbox");
  });
});

describe("AppError mapping", () => {
  it("keeps CUTOFF_PASSED as a typed 409", () => {
    const error = new AppError("CUTOFF_PASSED", "chiuso", 409);
    expect(error.code).toBe("CUTOFF_PASSED");
    expect(error.status).toBe(409);
  });
});
