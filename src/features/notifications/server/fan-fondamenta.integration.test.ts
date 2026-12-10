import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

import { completeFanOnboarding } from "@/features/auth/server/fan-onboarding-service";
import {
  DELIVERY_STATUS,
  MATCH_GOAL_NOTIFICATION_TYPE,
  MATCH_START_NOTIFICATION_TYPE,
} from "../constants";
import { goalDedupeKey, kickoffDedupeKey } from "../lib/idempotency";

vi.mock("./send-channel", () => ({
  isPushSendConfigured: vi.fn(() => true),
  sendFanPush: vi.fn(),
}));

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
const nowOpen = new Date("2026-06-15T10:00:00.000Z");

const {
  enqueueFanNotifications,
  processPendingDeliveries,
} = await import("./notification-service");
const { dispatchDueMatchStartNotifications } = await import("./kickoff-dispatcher");
const { sendFanPush } = await import("./send-channel");
const mockedSend = vi.mocked(sendFanPush);

type Ids = {
  schoolId: string;
  competitionId: string;
  sandboxCompetitionId: string;
  homeTeamId: string;
  awayTeamId: string;
  sandboxTeamId: string;
  userId: string;
  sandboxUserId: string;
  matchId: string;
  sandboxMatchId: string;
  deviceId: string;
};

const ids: Partial<Ids> = {};
const suffix = randomUUID().slice(0, 8);

async function cleanup() {
  const userIds = [ids.userId, ids.sandboxUserId].filter(Boolean) as string[];
  if (userIds.length) {
    await prisma.notificationDelivery.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.notificationPreference.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.pushDevice.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.followedMatch.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.user.updateMany({
      where: { id: { in: userIds } },
      data: { favoriteTeamId: null },
    });
  }
  if (ids.matchId) await prisma.match.deleteMany({ where: { id: ids.matchId } });
  if (ids.sandboxMatchId) await prisma.match.deleteMany({ where: { id: ids.sandboxMatchId } });
  if (userIds.length) await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  const teamIds = [ids.homeTeamId, ids.awayTeamId, ids.sandboxTeamId].filter(Boolean) as string[];
  if (teamIds.length) await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
  if (ids.schoolId) await prisma.school.deleteMany({ where: { id: ids.schoolId } });
  const competitionIds = [ids.competitionId, ids.sandboxCompetitionId].filter(Boolean) as string[];
  if (competitionIds.length) {
    await prisma.competition.deleteMany({
      where: { id: { in: competitionIds }, slug: { contains: suffix } },
    });
  }
}

describe.skipIf(!ready)("fan fondamenta (postgres)", () => {
  beforeAll(async () => {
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

    const sandbox =
      (await prisma.competition.findUnique({ where: { slug: "leonessa-cup-sandbox" } })) ??
      (await prisma.competition.create({
        data: {
          name: `Sandbox ${suffix}`,
          slug: "leonessa-cup-sandbox",
          season: "2026",
          startDate: new Date("2026-01-01"),
          endDate: new Date("2026-12-31"),
        },
      }));
    ids.sandboxCompetitionId = sandbox.id;

    const school = await prisma.school.create({
      data: {
        name: `Scuola Fan ${suffix}`,
        shortName: `SF${suffix.slice(0, 6)}`,
      },
    });
    ids.schoolId = school.id;

    const home = await prisma.team.create({
      data: {
        name: `Home ${suffix}`,
        schoolId: school.id,
        competitionId: cup.id,
      },
    });
    const away = await prisma.team.create({
      data: {
        name: `Away ${suffix}`,
        schoolId: school.id,
        competitionId: cup.id,
      },
    });
    ids.homeTeamId = home.id;
    ids.awayTeamId = away.id;

    const sandboxTeam = await prisma.team.create({
      data: {
        name: `Sandbox Team ${suffix}`,
        schoolId: school.id,
        competitionId: sandbox.id,
      },
    });
    ids.sandboxTeamId = sandboxTeam.id;

    const user = await prisma.user.create({
      data: {
        email: `fan-${suffix}@leonessa.test`,
        name: "Fan",
        surname: "Test",
        schoolId: school.id,
        favoriteTeamId: home.id,
      },
    });
    ids.userId = user.id;

    const sandboxUser = await prisma.user.create({
      data: {
        email: `sandbox-${suffix}@leonessacup.test`,
        name: "Sandbox",
        surname: "User",
        schoolId: school.id,
      },
    });
    ids.sandboxUserId = sandboxUser.id;

    const device = await prisma.pushDevice.create({
      data: {
        userId: user.id,
        token: `token-${suffix}`,
        platform: "android",
      },
    });
    ids.deviceId = device.id;

    const match = await prisma.match.create({
      data: {
        competitionId: cup.id,
        homeTeamId: home.id,
        awayTeamId: away.id,
        startAt: new Date(nowOpen.getTime() - 60_000),
        status: "SCHEDULED",
        venue: "Campo test",
      },
    });
    ids.matchId = match.id;

    const sandboxMatch = await prisma.match.create({
      data: {
        competitionId: sandbox.id,
        homeTeamId: sandboxTeam.id,
        awayTeamId: sandboxTeam.id,
        startAt: new Date(nowOpen.getTime() - 60_000),
        status: "SCHEDULED",
        venue: "Sandbox",
      },
    });
    ids.sandboxMatchId = sandboxMatch.id;
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it("sends PENDING then SENT without duplicating on a second enqueue", async () => {
    mockedSend.mockResolvedValue({ ok: true, messageId: "m-1" });
    const input = {
      kind: MATCH_START_NOTIFICATION_TYPE,
      userIds: [ids.userId!],
      title: "Kickoff",
      body: "Partita iniziata",
      linkUrl: `/live/${ids.matchId}`,
      matchId: ids.matchId,
      dedupeKeyForUser: (userId: string) => kickoffDedupeKey(ids.matchId!, userId),
      idempotencyKeyForDevice: (_userId: string, deviceId: string) =>
        `kickoff-test-${suffix}:${deviceId}`,
      now: nowOpen,
    };
    await enqueueFanNotifications(input);
    const first = await processPendingDeliveries(nowOpen);
    expect(first.sent).toBe(1);

    await enqueueFanNotifications(input);
    const second = await processPendingDeliveries(nowOpen);
    expect(second.sent).toBe(0);

    const deliveries = await prisma.notificationDelivery.findMany({
      where: { userId: ids.userId, idempotencyKey: { startsWith: `kickoff-test-${suffix}` } },
    });
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]?.status).toBe(DELIVERY_STATUS.SENT);
  });

  it("retries failed delivery without a duplicate row and stops at the third FAILED", async () => {
    mockedSend.mockResolvedValue({
      ok: false,
      errorCode: "unavailable",
      errorMessage: "tmp",
      invalidToken: false,
    });
    const device = await prisma.pushDevice.create({
      data: {
        userId: ids.userId!,
        token: `retry-${suffix}`,
        platform: "android",
      },
    });
    await prisma.pushDevice.updateMany({
      where: { userId: ids.userId, id: { not: device.id } },
      data: { enabled: false },
    });
    await enqueueFanNotifications({
      kind: MATCH_START_NOTIFICATION_TYPE,
      userIds: [ids.userId!],
      title: "Retry",
      body: "Retry body",
      linkUrl: `/live/${ids.matchId}`,
      matchId: ids.matchId,
      dedupeKeyForUser: (userId) => `retry-inbox-${suffix}:${userId}`,
      idempotencyKeyForDevice: (_userId, deviceId) => `retry-del-${suffix}:${deviceId}`,
      now: nowOpen,
    });

    const t1 = await processPendingDeliveries(nowOpen);
    expect(t1.failed).toBeGreaterThanOrEqual(1);
    let row = await prisma.notificationDelivery.findFirst({
      where: { idempotencyKey: `retry-del-${suffix}:${device.id}` },
    });
    expect(row?.status).toBe(DELIVERY_STATUS.PENDING);
    expect(row?.attemptCount).toBe(1);

    const tooSoon = await processPendingDeliveries(new Date(nowOpen.getTime() + 10_000));
    expect(tooSoon.processed).toBe(0);
    const stillOne = await prisma.notificationDelivery.count({
      where: { idempotencyKey: `retry-del-${suffix}:${device.id}` },
    });
    expect(stillOne).toBe(1);

    await processPendingDeliveries(new Date(nowOpen.getTime() + 60_000));
    row = await prisma.notificationDelivery.findFirst({
      where: { idempotencyKey: `retry-del-${suffix}:${device.id}` },
    });
    expect(row?.status).toBe(DELIVERY_STATUS.PENDING);
    expect(row?.attemptCount).toBe(2);

    await processPendingDeliveries(new Date(nowOpen.getTime() + 6 * 60_000));
    row = await prisma.notificationDelivery.findFirst({
      where: { idempotencyKey: `retry-del-${suffix}:${device.id}` },
    });
    expect(row?.status).toBe(DELIVERY_STATUS.FAILED);
    expect(row?.attemptCount).toBe(3);
    await prisma.pushDevice.updateMany({
      where: { userId: ids.userId },
      data: { enabled: true },
    });
  });

  it("disables the device when the push token is invalid", async () => {
    mockedSend.mockResolvedValue({
      ok: false,
      errorCode: "messaging/registration-token-not-registered",
      errorMessage: "gone",
      invalidToken: true,
    });
    const device = await prisma.pushDevice.create({
      data: {
        userId: ids.userId!,
        token: `invalid-${suffix}`,
        platform: "android",
      },
    });
    await prisma.pushDevice.updateMany({
      where: { userId: ids.userId, id: { not: device.id } },
      data: { enabled: false },
    });
    await enqueueFanNotifications({
      kind: MATCH_START_NOTIFICATION_TYPE,
      userIds: [ids.userId!],
      title: "Invalid",
      body: "Invalid",
      linkUrl: `/live/${ids.matchId}`,
      matchId: ids.matchId,
      dedupeKeyForUser: (userId) => `invalid-inbox-${suffix}:${userId}`,
      idempotencyKeyForDevice: (_userId, deviceId) => `invalid-del-${suffix}:${deviceId}`,
      now: nowOpen,
    });
    await processPendingDeliveries(nowOpen);
    const updated = await prisma.pushDevice.findUnique({ where: { id: device.id } });
    expect(updated?.enabled).toBe(false);
    expect(updated?.revokedAt).not.toBeNull();
    await prisma.pushDevice.updateMany({
      where: { userId: ids.userId, id: { not: device.id } },
      data: { enabled: true },
    });
  });

  it("does not create a push delivery when pushGoals is false, and delays push in quiet hours while writing the inbox", async () => {
    await prisma.notificationPreference.create({
      data: {
        userId: ids.userId!,
        pushGoals: false,
      },
    });
    const quietNow = new Date("2026-12-09T21:30:00.000Z");
    const goalResult = await enqueueFanNotifications({
      kind: MATCH_GOAL_NOTIFICATION_TYPE,
      userIds: [ids.userId!],
      title: "Gol",
      body: "Gol",
      linkUrl: `/live/${ids.matchId}`,
      matchId: ids.matchId,
      dedupeKeyForUser: (userId) => goalDedupeKey(`evt-${suffix}`, userId),
      idempotencyKeyForDevice: (_userId, deviceId) => `goal-off-${suffix}:${deviceId}`,
      now: quietNow,
    });
    expect(goalResult.inbox).toBe(0);
    const goalDeliveries = await prisma.notificationDelivery.count({
      where: { idempotencyKey: { startsWith: `goal-off-${suffix}` } },
    });
    expect(goalDeliveries).toBe(0);

    await prisma.notificationPreference.update({
      where: { userId: ids.userId! },
      data: { pushGoals: true, pushKickoff: true },
    });

    const quietEnqueue = await enqueueFanNotifications({
      kind: MATCH_START_NOTIFICATION_TYPE,
      userIds: [ids.userId!],
      title: "Quiet",
      body: "Quiet",
      linkUrl: `/live/${ids.matchId}`,
      matchId: ids.matchId,
      dedupeKeyForUser: (userId) => `quiet-inbox-${suffix}:${userId}`,
      idempotencyKeyForDevice: (_userId, deviceId) => `quiet-del-${suffix}:${deviceId}`,
      now: quietNow,
    });
    expect(quietEnqueue.inbox).toBe(1);
    const quietDelivery = await prisma.notificationDelivery.findFirst({
      where: { idempotencyKey: { startsWith: `quiet-del-${suffix}` }, deviceId: ids.deviceId },
    });
    expect(quietDelivery?.status).toBe(DELIVERY_STATUS.PENDING);
    expect(quietDelivery?.nextAttemptAt?.toISOString()).toBe("2026-12-10T07:00:00.000Z");

    mockedSend.mockClear();
    const processedQuiet = await processPendingDeliveries(quietNow);
    expect(processedQuiet.sent).toBe(0);
    expect(mockedSend).not.toHaveBeenCalled();
    const inbox = await prisma.notification.findFirst({
      where: { dedupeKey: `quiet-inbox-${suffix}:${ids.userId}` },
    });
    expect(inbox).not.toBeNull();
  });

  it("includes the favorite-team audience on kickoff even without a follow", async () => {
    mockedSend.mockResolvedValue({ ok: true, messageId: "fav" });
    await prisma.followedMatch.deleteMany({ where: { userId: ids.userId, matchId: ids.matchId } });
    await dispatchDueMatchStartNotifications(nowOpen);
    const inbox = await prisma.notification.findFirst({
      where: { userId: ids.userId, dedupeKey: kickoffDedupeKey(ids.matchId!, ids.userId!) },
    });
    expect(inbox).not.toBeNull();
  });

  it("rejects a missing favorite team with 400 and records a skip", async () => {
    await expect(
      completeFanOnboarding(ids.userId!, { favoriteTeamId: randomUUID() }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", status: 400 });

    const skipped = await completeFanOnboarding(ids.userId!, { skipped: true, favoriteTeamId: null });
    expect(skipped.fanOnboardingSkippedAt).not.toBeNull();
    expect(skipped.favoriteTeamId).toBeNull();
  });

  it("does not notify sandbox users from the production tick", async () => {
    await prisma.followedMatch.create({
      data: { userId: ids.sandboxUserId!, matchId: ids.matchId! },
    });
    await prisma.pushDevice.create({
      data: {
        userId: ids.sandboxUserId!,
        token: `sandbox-${suffix}`,
        platform: "android",
      },
    });
    mockedSend.mockClear();
    await dispatchDueMatchStartNotifications(nowOpen);
    const sandboxInbox = await prisma.notification.count({
      where: { userId: ids.sandboxUserId },
    });
    expect(sandboxInbox).toBe(0);
  });
});
