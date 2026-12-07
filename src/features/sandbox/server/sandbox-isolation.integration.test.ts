import { existsSync, readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { getMatchdayRound } from "@/features/fanta/lib/scoring-engine";

const SANDBOX_SLUG = "leonessa-cup-sandbox";
const SANDBOX_ACTIVITY_TITLE_PREFIX = "[leonessa-sandbox] ";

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
  suffix: string;
  createdSandboxCompetition: boolean;
  createdMatchday: boolean;
  schoolIds: string[];
  realCompetitionId: string;
  sandboxCompetitionId: string;
  realUserId: string;
  sandboxUserId: string;
  sandboxPlayerUserIds: string[];
  realPlayerUserId: string;
  realTeamIds: string[];
  sandboxTeamIds: string[];
  realPlayerId: string;
  sandboxPlayerIds: string[];
  realFantasyTeamId: string;
  sandboxFantasyTeamId: string;
  matchdayId: string;
  matchdayStartedAt: Date | null;
  matchdayCompletedAt: Date | null;
  matchdayValueUpdatedAt: Date | null;
  realMatchId: string;
  sandboxMatchId: string;
  realPredictionId: string;
  sandboxMatchPredictionId: string;
  referralId: string;
  referralCodeId: string;
  pointTransactionId: string;
  activityId: string;
  newsId: string;
  notificationId: string;
  eventId: string;
  realHistoryId: string;
  realStatId: string;
  pushDeviceId: string;
};

const fixture: Partial<Fixture> = {};
const previousSandboxMode = process.env.APP_SANDBOX_MODE;

type IsolationServices = {
  closeSandboxMatchday: typeof import("@/features/fanta/server/sandbox-close-day-service").closeSandboxMatchday;
  recalculateSandbox: typeof import("@/features/fanta/server/sandbox-recalc-service").recalculateSandbox;
  resetSandboxMatchScenario: typeof import("@/features/fanta/server/sandbox-recalc-service").resetSandboxMatchScenario;
  getPlayerInspector: typeof import("@/features/fanta/server/control-center-service").getPlayerInspector;
  getTeamInspector: typeof import("@/features/fanta/server/control-center-service").getTeamInspector;
  simulateMatchStartedPush: typeof import("@/features/notifications/server/sandbox-push").simulateMatchStartedPush;
  resetSandbox: typeof import("./sandbox-service").resetSandbox;
  simulateAchievement: typeof import("./sandbox-service").simulateAchievement;
  simulateEvent: typeof import("./sandbox-service").simulateEvent;
  simulateMarket: typeof import("./sandbox-service").simulateMarket;
  simulateMatchday: typeof import("./sandbox-service").simulateMatchday;
  simulateNotification: typeof import("./sandbox-service").simulateNotification;
};

let services: IsolationServices;

async function realPlayerMarketChecksum() {
  const players = await prisma.teamMember.findMany({
    where: { team: { competition: { slug: { not: SANDBOX_SLUG } } } },
    select: { id: true, fantasyValue: true },
    orderBy: { id: "asc" },
  });
  const histories = await prisma.fantasyPlayerValueHistory.findMany({
    where: { playerId: { in: players.map((player) => player.id) } },
    select: {
      id: true,
      playerId: true,
      oldValue: true,
      newValue: true,
      reason: true,
      createdAt: true,
    },
    orderBy: [{ playerId: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  return JSON.stringify({ players, histories });
}

async function snapshotSentinels(options?: { includeSandboxMatchPrediction?: boolean }) {
  const matchday = await prisma.fantasyMatchday.findUnique({
    where: { id: fixture.matchdayId! },
    select: { round: true, startedAt: true, completedAt: true, valueUpdatedAt: true },
  });
  const realTeam = await prisma.fantasyTeam.findUnique({
    where: { id: fixture.realFantasyTeamId! },
    select: { totalPoints: true, budgetLp: true },
  });
  const realPlayer = await prisma.teamMember.findUnique({
    where: { id: fixture.realPlayerId! },
    select: { fantasyValue: true },
  });
  const history = await prisma.fantasyPlayerValueHistory.findMany({
    where: { playerId: fixture.realPlayerId },
    select: { id: true, oldValue: true, newValue: true, reason: true },
    orderBy: { id: "asc" },
  });
  const stat = await prisma.fantasyPlayerStat.findUnique({
    where: { playerId: fixture.realPlayerId },
    select: { totalPoints: true, matches: true, goals: true },
  });
  const predictionIds =
    (options?.includeSandboxMatchPrediction ?? true)
      ? [fixture.realPredictionId!, fixture.sandboxMatchPredictionId!]
      : [fixture.realPredictionId!];
  const predictions = await prisma.matchPrediction.findMany({
    where: { id: { in: predictionIds } },
    select: { id: true, status: true, settledAt: true, rewardAmount: true },
    orderBy: { id: "asc" },
  });
  const lp = await prisma.userLPBalance.findUnique({
    where: { userId: fixture.realUserId },
    select: { balance: true, lifetimeEarned: true },
  });
  const activity = await prisma.fantasyActivity.findUnique({
    where: { id: fixture.activityId! },
    select: { title: true },
  });
  const news = await prisma.newsArticle.findUnique({
    where: { id: fixture.newsId! },
    select: { slug: true, title: true, deletedAt: true },
  });
  const notification = await prisma.notification.findUnique({
    where: { id: fixture.notificationId! },
    select: { title: true },
  });
  const event = await prisma.event.findUnique({
    where: { id: fixture.eventId! },
    select: { title: true },
  });
  const referral = await prisma.referral.findUnique({
    where: { id: fixture.referralId! },
    select: { id: true, referrerId: true, referredUserId: true },
  });
  const pointTx = await prisma.pointTransaction.findUnique({
    where: { id: fixture.pointTransactionId! },
    select: { amount: true, userId: true, sourceType: true },
  });
  const notificationCount = await prisma.notification.count({
    where: { userId: fixture.realUserId },
  });
  const deliveryCount = await prisma.notificationDelivery.count({
    where: { userId: fixture.realUserId },
  });
  const achievementCount = await prisma.fantasyAchievement.count({
    where: { userId: fixture.realUserId },
  });
  return JSON.stringify({
    matchday,
    realTeam,
    realPlayer,
    history,
    stat,
    predictions,
    lp,
    activity,
    news,
    notification,
    event,
    referral,
    pointTx,
    notificationCount,
    deliveryCount,
    achievementCount,
  });
}

async function expectAppError(promise: Promise<unknown>, status: number) {
  await expect(promise).rejects.toMatchObject({ status, name: "AppError" });
}

describe.skipIf(!shouldRun)("sandbox dataset isolation (postgres)", () => {
  beforeAll(async () => {
    process.env.APP_SANDBOX_MODE = "true";
    const [closeDay, recalc, control, push, sandbox] = await Promise.all([
      import("@/features/fanta/server/sandbox-close-day-service"),
      import("@/features/fanta/server/sandbox-recalc-service"),
      import("@/features/fanta/server/control-center-service"),
      import("@/features/notifications/server/sandbox-push"),
      import("./sandbox-service"),
    ]);
    services = {
      closeSandboxMatchday: closeDay.closeSandboxMatchday,
      recalculateSandbox: recalc.recalculateSandbox,
      resetSandboxMatchScenario: recalc.resetSandboxMatchScenario,
      getPlayerInspector: control.getPlayerInspector,
      getTeamInspector: control.getTeamInspector,
      simulateMatchStartedPush: push.simulateMatchStartedPush,
      resetSandbox: sandbox.resetSandbox,
      simulateAchievement: sandbox.simulateAchievement,
      simulateEvent: sandbox.simulateEvent,
      simulateMarket: sandbox.simulateMarket,
      simulateMatchday: sandbox.simulateMatchday,
      simulateNotification: sandbox.simulateNotification,
    };
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
    fixture.suffix = suffix;

    const realSchool = await prisma.school.create({
      data: {
        name: `Isolation Real ${suffix}`,
        shortName: `IR${suffix.slice(0, 10)}`,
      },
    });
    const sandboxSchool = await prisma.school.create({
      data: {
        name: `Isolation Sandbox ${suffix}`,
        shortName: `IS${suffix.slice(0, 10)}`,
      },
    });
    fixture.schoolIds = [realSchool.id, sandboxSchool.id];

    const realCompetition = await prisma.competition.create({
      data: {
        name: `Isolation Real Cup ${suffix}`,
        slug: `iso-real-${suffix}`,
        season: "2026",
        status: "ACTIVE",
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2026-12-31T00:00:00.000Z"),
      },
    });
    fixture.realCompetitionId = realCompetition.id;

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

    const realUser = await prisma.user.create({
      data: { email: `real-${suffix}@example.com`, name: "Real", surname: "User" },
    });
    const sandboxUser = await prisma.user.create({
      data: {
        email: `sandbox-${suffix}@leonessacup.test`,
        name: "Sandbox",
        surname: "User",
      },
    });
    const realPlayerUser = await prisma.user.create({
      data: { email: `player-real-${suffix}@example.com`, name: "Real", surname: "Player" },
    });
    const sandboxPlayerUsers = await Promise.all(
      [1, 2, 3].map((index) =>
        prisma.user.create({
          data: {
            email: `sandbox-player-${suffix}-${index}@leonessacup.test`,
            name: "Sandbox",
            surname: `Player${index}`,
          },
        }),
      ),
    );
    fixture.realUserId = realUser.id;
    fixture.sandboxUserId = sandboxUser.id;
    fixture.realPlayerUserId = realPlayerUser.id;
    fixture.sandboxPlayerUserIds = sandboxPlayerUsers.map((user) => user.id);

    const realHome = await prisma.team.create({
      data: {
        competitionId: realCompetition.id,
        schoolId: realSchool.id,
        name: `Iso Real Home ${suffix}`,
      },
    });
    const realAway = await prisma.team.create({
      data: {
        competitionId: realCompetition.id,
        schoolId: realSchool.id,
        name: `Iso Real Away ${suffix}`,
      },
    });
    const sandboxHome = await prisma.team.create({
      data: {
        competitionId: fixture.sandboxCompetitionId,
        schoolId: sandboxSchool.id,
        name: `Iso Sand Home ${suffix}`,
      },
    });
    const sandboxAway = await prisma.team.create({
      data: {
        competitionId: fixture.sandboxCompetitionId,
        schoolId: sandboxSchool.id,
        name: `Iso Sand Away ${suffix}`,
      },
    });
    fixture.realTeamIds = [realHome.id, realAway.id];
    fixture.sandboxTeamIds = [sandboxHome.id, sandboxAway.id];

    const realPlayer = await prisma.teamMember.create({
      data: {
        teamId: realHome.id,
        userId: realPlayerUser.id,
        role: "PLAYER",
        fantasyRole: "ATTACCANTE",
        fantasyValue: 42,
      },
    });
    const sandboxPlayers = await Promise.all(
      sandboxPlayerUsers.map((user, index) =>
        prisma.teamMember.create({
          data: {
            teamId: index === 2 ? sandboxAway.id : sandboxHome.id,
            userId: user.id,
            role: "PLAYER",
            fantasyRole: index === 0 ? "PORTIERE" : "ATTACCANTE",
            fantasyValue: 25,
          },
        }),
      ),
    );
    fixture.realPlayerId = realPlayer.id;
    fixture.sandboxPlayerIds = sandboxPlayers.map((player) => player.id);

    const history = await prisma.fantasyPlayerValueHistory.create({
      data: {
        playerId: realPlayer.id,
        oldValue: 40,
        newValue: 42,
        reason: "Sentinel history",
      },
    });
    fixture.realHistoryId = history.id;
    const stat = await prisma.fantasyPlayerStat.create({
      data: {
        playerId: realPlayer.id,
        totalPoints: 999,
        matches: 3,
        goals: 1,
      },
    });
    fixture.realStatId = stat.id;

    const realFantasy = await prisma.fantasyTeam.create({
      data: {
        userId: realUser.id,
        name: `Real XI ${suffix}`,
        totalPoints: 777,
        budgetLp: 321,
      },
    });
    const sandboxFantasy = await prisma.fantasyTeam.create({
      data: {
        userId: sandboxUser.id,
        name: `Sandbox XI ${suffix}`,
        totalPoints: 12,
        budgetLp: 400,
      },
    });
    fixture.realFantasyTeamId = realFantasy.id;
    fixture.sandboxFantasyTeamId = sandboxFantasy.id;
    await prisma.fantasyTeamPlayer.create({
      data: {
        fantasyTeamId: realFantasy.id,
        playerId: sandboxPlayers[0]!.id,
        role: "ATTACCANTE",
        status: "STARTER",
        isCaptain: true,
        purchaseCost: 25,
      },
    });
    await prisma.fantasyTeamPlayer.create({
      data: {
        fantasyTeamId: sandboxFantasy.id,
        playerId: realPlayer.id,
        role: "ATTACCANTE",
        status: "STARTER",
        isCaptain: true,
        purchaseCost: 42,
      },
    });

    const round = getMatchdayRound(new Date());
    await prisma.sandboxAuditLog.deleteMany({
      where: { action: "close-day", entityId: `close-day:${round}` },
    });
    const existingMatchday = await prisma.fantasyMatchday.findUnique({ where: { round } });
    if (existingMatchday) {
      fixture.matchdayId = existingMatchday.id;
      fixture.matchdayStartedAt = existingMatchday.startedAt;
      fixture.matchdayCompletedAt = existingMatchday.completedAt;
      fixture.matchdayValueUpdatedAt = existingMatchday.valueUpdatedAt;
      fixture.createdMatchday = false;
    } else {
      const matchday = await prisma.fantasyMatchday.create({
        data: {
          round,
          startedAt: new Date("2020-01-01T00:00:00.000Z"),
          completedAt: new Date("2020-01-01T12:00:00.000Z"),
          valueUpdatedAt: new Date("2020-01-01T13:00:00.000Z"),
        },
      });
      fixture.matchdayId = matchday.id;
      fixture.matchdayStartedAt = matchday.startedAt;
      fixture.matchdayCompletedAt = matchday.completedAt;
      fixture.matchdayValueUpdatedAt = matchday.valueUpdatedAt;
      fixture.createdMatchday = true;
    }

    const now = new Date();
    const realMatch = await prisma.match.create({
      data: {
        competitionId: realCompetition.id,
        homeTeamId: realHome.id,
        awayTeamId: realAway.id,
        startAt: now,
        status: "FINISHED",
        homeScore: 1,
        awayScore: 0,
      },
    });
    const sandboxMatch = await prisma.match.create({
      data: {
        competitionId: fixture.sandboxCompetitionId,
        homeTeamId: sandboxHome.id,
        awayTeamId: sandboxAway.id,
        startAt: now,
        status: "FINISHED",
        homeScore: 2,
        awayScore: 1,
      },
    });
    fixture.realMatchId = realMatch.id;
    fixture.sandboxMatchId = sandboxMatch.id;
    await prisma.matchEvent.create({
      data: { matchId: realMatch.id, type: "GOAL", minute: 10, playerId: realPlayer.id },
    });
    await prisma.matchEvent.create({
      data: {
        matchId: sandboxMatch.id,
        type: "GOAL",
        minute: 8,
        playerId: sandboxPlayers[1]!.id,
      },
    });

    const realPrediction = await prisma.matchPrediction.create({
      data: { userId: realUser.id, matchId: realMatch.id, choice: "HOME", status: "OPEN" },
    });
    const sandboxPrediction = await prisma.matchPrediction.create({
      data: { userId: realUser.id, matchId: sandboxMatch.id, choice: "AWAY", status: "OPEN" },
    });
    fixture.realPredictionId = realPrediction.id;
    fixture.sandboxMatchPredictionId = sandboxPrediction.id;

    await prisma.userLPBalance.create({
      data: { userId: realUser.id, balance: 150, lifetimeEarned: 150 },
    });

    const referralCode = await prisma.referralCode.create({
      data: { userId: realUser.id, code: `iso${suffix.slice(-10)}` },
    });
    fixture.referralCodeId = referralCode.id;
    const referral = await prisma.referral.create({
      data: {
        referralCodeId: referralCode.id,
        referrerId: realUser.id,
        referredUserId: sandboxUser.id,
        status: "COMPLETED",
      },
    });
    fixture.referralId = referral.id;
    const pointTx = await prisma.pointTransaction.create({
      data: {
        userId: realUser.id,
        amount: 50,
        type: "LP",
        sourceType: "REFERRAL",
        sourceId: referral.id,
        reason: "Referral isolation sentinel",
      },
    });
    fixture.pointTransactionId = pointTx.id;

    const activity = await prisma.fantasyActivity.create({
      data: { type: "big_points", title: "Sandbox sentinel" },
    });
    fixture.activityId = activity.id;
    const news = await prisma.newsArticle.create({
      data: {
        competitionId: realCompetition.id,
        title: "News sandbox lookalike",
        slug: `sandbox-${suffix}`,
        content: "Sentinel article on the real competition.",
        type: "ARTICLE",
        status: "PUBLISHED",
        publishedAt: now,
      },
    });
    fixture.newsId = news.id;
    const notification = await prisma.notification.create({
      data: {
        userId: realUser.id,
        type: "SYSTEM",
        title: "Notifica Sandbox",
        body: "Sentinel notification",
        sentAt: now,
      },
    });
    fixture.notificationId = notification.id;
    const event = await prisma.event.create({
      data: {
        competitionId: realCompetition.id,
        title: "Evento Sandbox",
        startAt: now,
      },
    });
    fixture.eventId = event.id;

    await prisma.followedMatch.create({
      data: { userId: realUser.id, matchId: sandboxMatch.id },
    });
    const device = await prisma.pushDevice.create({
      data: {
        userId: realUser.id,
        token: `iso-token-${suffix}`,
        platform: "web",
        enabled: true,
      },
    });
    fixture.pushDeviceId = device.id;
  }, 60_000);

  afterAll(async () => {
    process.env.APP_SANDBOX_MODE = previousSandboxMode;
    const ids = fixture;
    try {
      if (ids.sandboxMatchId) {
        await prisma.followedMatch.deleteMany({ where: { matchId: ids.sandboxMatchId } });
        await prisma.matchPrediction.deleteMany({ where: { matchId: ids.sandboxMatchId } });
      }
      if (ids.realMatchId) {
        await prisma.matchPrediction.deleteMany({ where: { matchId: ids.realMatchId } });
        await prisma.matchEvent.deleteMany({ where: { matchId: ids.realMatchId } });
      }
      if (ids.sandboxTeamIds?.length) {
        await prisma.match.deleteMany({
          where: {
            OR: [
              { homeTeamId: { in: ids.sandboxTeamIds } },
              { awayTeamId: { in: ids.sandboxTeamIds } },
            ],
          },
        });
      }
      if (ids.realMatchId) {
        await prisma.match.deleteMany({ where: { id: ids.realMatchId } });
      }
      if (ids.realFantasyTeamId) {
        await prisma.fantasyTeamPlayer.deleteMany({
          where: { fantasyTeamId: ids.realFantasyTeamId },
        });
        await prisma.fantasyScore.deleteMany({ where: { fantasyTeamId: ids.realFantasyTeamId } });
        await prisma.fantasyTeam.deleteMany({ where: { id: ids.realFantasyTeamId } });
      }
      if (ids.sandboxFantasyTeamId) {
        await prisma.fantasyTeamPlayer.deleteMany({
          where: { fantasyTeamId: ids.sandboxFantasyTeamId },
        });
        await prisma.fantasyScore.deleteMany({
          where: { fantasyTeamId: ids.sandboxFantasyTeamId },
        });
        await prisma.fantasySubstitution.deleteMany({
          where: { fantasyTeamId: ids.sandboxFantasyTeamId },
        });
        await prisma.fantasyTeam.deleteMany({ where: { id: ids.sandboxFantasyTeamId } });
      }
      if (ids.realPlayerId) {
        await prisma.fantasyPlayerValueHistory.deleteMany({
          where: { playerId: ids.realPlayerId },
        });
        await prisma.fantasyPlayerStat.deleteMany({ where: { playerId: ids.realPlayerId } });
      }
      if (ids.sandboxPlayerIds?.length) {
        await prisma.fantasyPlayerValueHistory.deleteMany({
          where: { playerId: { in: ids.sandboxPlayerIds } },
        });
        await prisma.fantasyPlayerStat.deleteMany({
          where: { playerId: { in: ids.sandboxPlayerIds } },
        });
        await prisma.fantasyTeamPlayer.deleteMany({
          where: { playerId: { in: ids.sandboxPlayerIds } },
        });
        await prisma.teamMember.deleteMany({ where: { id: { in: ids.sandboxPlayerIds } } });
      }
      if (ids.realPlayerId) {
        await prisma.teamMember.deleteMany({ where: { id: ids.realPlayerId } });
      }
      if (ids.sandboxTeamIds?.length) {
        await prisma.team.deleteMany({ where: { id: { in: ids.sandboxTeamIds } } });
      }
      if (ids.realTeamIds?.length) {
        await prisma.team.deleteMany({ where: { id: { in: ids.realTeamIds } } });
      }
      if (ids.newsId) await prisma.newsArticle.deleteMany({ where: { id: ids.newsId } });
      if (ids.eventId) await prisma.event.deleteMany({ where: { id: ids.eventId } });
      if (ids.activityId)
        await prisma.fantasyActivity.deleteMany({ where: { id: ids.activityId } });
      await prisma.fantasyActivity.deleteMany({
        where: { title: { startsWith: SANDBOX_ACTIVITY_TITLE_PREFIX } },
      });
      if (ids.sandboxCompetitionId) {
        await prisma.newsArticle.deleteMany({
          where: {
            competitionId: ids.sandboxCompetitionId,
            slug: { startsWith: "sandbox-update-" },
          },
        });
        await prisma.event.deleteMany({
          where: {
            competitionId: ids.sandboxCompetitionId,
            title: { startsWith: "Evento Sandbox " },
          },
        });
      }
      if (ids.pointTransactionId) {
        await prisma.pointTransaction.deleteMany({ where: { id: ids.pointTransactionId } });
      }
      if (ids.referralId) await prisma.referral.deleteMany({ where: { id: ids.referralId } });
      if (ids.referralCodeId) {
        await prisma.referralCode.deleteMany({ where: { id: ids.referralCodeId } });
      }
      if (ids.notificationId) {
        await prisma.notification.deleteMany({ where: { id: ids.notificationId } });
      }
      if (ids.realUserId) {
        await prisma.notification.deleteMany({ where: { userId: ids.realUserId } });
        await prisma.notificationDelivery.deleteMany({ where: { userId: ids.realUserId } });
        await prisma.pushDevice.deleteMany({ where: { userId: ids.realUserId } });
        await prisma.userLPBalance.deleteMany({ where: { userId: ids.realUserId } });
        await prisma.sandboxAuditLog.deleteMany({ where: { adminId: ids.realUserId } });
      }
      if (ids.createdMatchday && ids.matchdayId) {
        await prisma.fantasyScore.deleteMany({ where: { matchdayId: ids.matchdayId } });
        await prisma.fantasyMatchday.deleteMany({ where: { id: ids.matchdayId } });
      }
      if (ids.createdSandboxCompetition && ids.sandboxCompetitionId) {
        await prisma.competition.deleteMany({ where: { id: ids.sandboxCompetitionId } });
      }
      if (ids.realCompetitionId) {
        await prisma.competition.deleteMany({ where: { id: ids.realCompetitionId } });
      }
      if (ids.schoolIds?.length) {
        await prisma.school.deleteMany({ where: { id: { in: ids.schoolIds } } });
      }
      const userIds = [
        ids.realUserId,
        ids.sandboxUserId,
        ids.realPlayerUserId,
        ...(ids.sandboxPlayerUserIds ?? []),
      ].filter((id): id is string => Boolean(id));
      if (userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } finally {
      await prisma.$disconnect();
    }
  }, 60_000);

  it("simulateMarket leaves every real TeamMember value and history identical and updates a sandbox player", async () => {
    const beforeMarket = await realPlayerMarketChecksum();
    const beforeSandbox = await prisma.teamMember.findMany({
      where: { id: { in: fixture.sandboxPlayerIds } },
      select: { id: true, fantasyValue: true },
      orderBy: { id: "asc" },
    });
    const result = await services.simulateMarket();
    expect(result.updated).toBeGreaterThan(0);
    const afterSandbox = await prisma.teamMember.findMany({
      where: { id: { in: fixture.sandboxPlayerIds } },
      select: { id: true, fantasyValue: true },
      orderBy: { id: "asc" },
    });
    const changed = afterSandbox.some(
      (player) =>
        player.fantasyValue !== beforeSandbox.find((item) => item.id === player.id)?.fantasyValue,
    );
    expect(changed).toBe(true);
    expect(await realPlayerMarketChecksum()).toBe(beforeMarket);
  });

  it("simulateMatchday does not mutate the sentinel FantasyMatchday or real team points", async () => {
    const before = await snapshotSentinels();
    await services.simulateMatchday();
    expect(await snapshotSentinels()).toBe(before);
    const matchday = await prisma.fantasyMatchday.findUnique({
      where: { id: fixture.matchdayId! },
    });
    expect(matchday?.startedAt?.toISOString() ?? null).toBe(
      fixture.matchdayStartedAt?.toISOString() ?? null,
    );
    expect(matchday?.completedAt?.toISOString() ?? null).toBe(
      fixture.matchdayCompletedAt?.toISOString() ?? null,
    );
    expect(matchday?.valueUpdatedAt?.toISOString() ?? null).toBe(
      fixture.matchdayValueUpdatedAt?.toISOString() ?? null,
    );
  });

  it("simulateNotification and simulateAchievement reject a real userId with 403 and write nothing", async () => {
    const before = await snapshotSentinels();
    await expectAppError(services.simulateNotification(fixture.realUserId), 403);
    await expectAppError(services.simulateAchievement(fixture.realUserId), 403);
    expect(await snapshotSentinels()).toBe(before);
  });

  it("inspectors 404 on real team and player ids", async () => {
    await expectAppError(services.getTeamInspector(fixture.realFantasyTeamId!), 404);
    await expectAppError(services.getPlayerInspector(fixture.realPlayerId!), 404);
  });

  it("simulateMatchStartedPush 404s on a real match and never notifies a real follower of a sandbox match", async () => {
    const before = await snapshotSentinels();
    await expectAppError(
      services.simulateMatchStartedPush(fixture.realUserId!, fixture.realMatchId),
      404,
    );
    expect(await snapshotSentinels()).toBe(before);
    await services.simulateMatchStartedPush(fixture.realUserId!, fixture.sandboxMatchId);
    expect(await snapshotSentinels()).toBe(before);
  });

  it("simulateEvent and real-id recalc/close/scenario-reset leave sentinels unchanged", async () => {
    const before = await snapshotSentinels();
    await services.simulateEvent();
    await expectAppError(services.recalculateSandbox(fixture.realMatchId!), 404);
    await expectAppError(
      services.closeSandboxMatchday(fixture.realMatchId!, fixture.realUserId!),
      404,
    );
    await expectAppError(services.resetSandboxMatchScenario(fixture.realMatchId!), 404);
    expect(await snapshotSentinels()).toBe(before);
  });

  it("sandbox close-day does not settle sentinel predictions or LP and does not stamp FantasyMatchday", async () => {
    const before = await snapshotSentinels();
    await services.closeSandboxMatchday(fixture.sandboxMatchId!, fixture.realUserId!);
    expect(await snapshotSentinels()).toBe(before);
    const matchday = await prisma.fantasyMatchday.findUnique({
      where: { id: fixture.matchdayId! },
    });
    expect(matchday?.valueUpdatedAt?.toISOString() ?? null).toBe(
      fixture.matchdayValueUpdatedAt?.toISOString() ?? null,
    );
  });

  it("sandbox recalc and scenario-reset do not change production sentinels", async () => {
    const before = await snapshotSentinels();
    await services.recalculateSandbox(fixture.sandboxMatchId!);
    expect(await snapshotSentinels()).toBe(before);
    await services.resetSandboxMatchScenario(fixture.sandboxMatchId!);
    expect(await snapshotSentinels()).toBe(before);
  });

  it("resetSandbox keeps mixed referrals, real news/activity sentinels, and production rows", async () => {
    const before = await snapshotSentinels({ includeSandboxMatchPrediction: false });
    expect(
      await prisma.matchPrediction.findUnique({
        where: { id: fixture.sandboxMatchPredictionId! },
      }),
    ).not.toBeNull();
    await services.resetSandbox();
    expect(await snapshotSentinels({ includeSandboxMatchPrediction: false })).toBe(before);
    // A prediction on a sandbox match is sandbox data: MatchPrediction cascades
    // when reset deletes the sandbox match.
    expect(
      await prisma.matchPrediction.findUnique({
        where: { id: fixture.sandboxMatchPredictionId! },
      }),
    ).toBeNull();
    const mixed = await prisma.referral.findUnique({ where: { id: fixture.referralId! } });
    expect(mixed).not.toBeNull();
    const sandboxUser = await prisma.user.findUnique({ where: { id: fixture.sandboxUserId! } });
    expect(sandboxUser).not.toBeNull();
    const activity = await prisma.fantasyActivity.findUnique({
      where: { id: fixture.activityId! },
    });
    expect(activity?.title).toBe("Sandbox sentinel");
    const news = await prisma.newsArticle.findUnique({ where: { id: fixture.newsId! } });
    expect(news).not.toBeNull();
  });
});
