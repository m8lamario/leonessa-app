import "server-only";

import { Prisma, type NotificationType, type PushDevice } from "@prisma/client";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

import {
  DELIVERY_RETRY_DELAYS_MS,
  DELIVERY_SKIP_REASON,
  DELIVERY_STATUS,
  MATCH_START_NOTIFICATION_TYPE,
  MAX_DELIVERY_ATTEMPTS,
  PUSH_RATE_LIMIT_PER_HOUR,
  type FanNotificationType,
} from "../constants";
import { liveDeepLinkForMatch, livePathForMatch } from "../lib/deep-link";
import {
  buildMatchStartIdempotencyKeyForDevice,
  inAppIdempotencyKey,
  kickoffDedupeKey,
} from "../lib/idempotency";
import { isWithinQuietHours, nextQuietHoursEnd } from "../lib/quiet-hours";
import { disablePushDeviceById, listEnabledDevicesForUsers } from "./device-service";
import {
  getNotificationPreferencesForUsers,
  isFanTypeEnabled,
} from "./preference-service";
import { isPushSendConfigured, sendFanPush } from "./send-channel";

export type MatchStartPayload = {
  matchId: string;
  startAt: Date;
  homeTeam: string;
  awayTeam: string;
};

export type FanEnqueueInput = {
  kind: FanNotificationType;
  inboxType?: NotificationType;
  userIds: string[];
  title: string;
  body: string;
  shortBody?: string;
  linkUrl: string;
  deepLink?: string;
  matchId?: string;
  dedupeKeyForUser: (userId: string) => string;
  idempotencyKeyForDevice: (userId: string, deviceId: string) => string;
  now?: Date;
  dryRun?: boolean;
};

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function buildMatchStartCopy(match: MatchStartPayload) {
  const versus = `${match.homeTeam} vs ${match.awayTeam}`;
  return {
    title: "⚽ Partita iniziata",
    body: `${versus}\n\nLa partita è iniziata.`,
    shortBody: `${versus} è iniziata`,
    linkUrl: livePathForMatch(match.matchId),
    deepLink: liveDeepLinkForMatch(match.matchId),
  };
}

async function recordInAppNotification(input: {
  userId: string;
  title: string;
  body: string;
  linkUrl: string;
  dedupeKey: string;
  inboxType: NotificationType;
}) {
  const existing = await prisma.notification.findUnique({
    where: { dedupeKey: input.dedupeKey },
    select: { id: true },
  });
  if (existing) return false;
  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.inboxType,
        title: input.title,
        body: input.body,
        linkUrl: input.linkUrl,
        dedupeKey: input.dedupeKey,
        sentAt: new Date(),
      },
    });
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

async function createDelivery(data: Prisma.NotificationDeliveryCreateInput) {
  const idempotencyKey = data.idempotencyKey;
  if (idempotencyKey) {
    const existing = await prisma.notificationDelivery.findUnique({
      where: { idempotencyKey },
      select: { id: true },
    });
    if (existing) return "duplicate" as const;
  }
  try {
    await prisma.notificationDelivery.create({ data });
    return "created" as const;
  } catch (error) {
    if (isUniqueViolation(error)) return "duplicate" as const;
    throw error;
  }
}

async function countRecentPushSends(userId: string, now: Date) {
  const from = new Date(now.getTime() - 60 * 60 * 1000);
  return prisma.notificationDelivery.count({
    where: {
      userId,
      status: { in: [DELIVERY_STATUS.SENT, DELIVERY_STATUS.DRY_RUN] },
      sentAt: { gte: from },
    },
  });
}

function nextRetryAt(attemptCount: number, now: Date): Date | null {
  const delay = DELIVERY_RETRY_DELAYS_MS[attemptCount - 1];
  if (delay == null) return null;
  return new Date(now.getTime() + delay);
}

export async function enqueueFanNotifications(input: FanEnqueueInput) {
  const uniqueUserIds = [...new Set(input.userIds)];
  const now = input.now ?? new Date();
  if (uniqueUserIds.length === 0) {
    return { inbox: 0, pending: 0, skipped: 0 };
  }

  const inboxType = input.inboxType ?? "MATCH";
  const dryRun = input.dryRun ?? !isPushSendConfigured();
  const preferences = await getNotificationPreferencesForUsers(uniqueUserIds);
  const devices = await listEnabledDevicesForUsers(uniqueUserIds);
  const devicesByUser = new Map<string, PushDevice[]>();
  for (const device of devices) {
    const list = devicesByUser.get(device.userId) ?? [];
    list.push(device);
    devicesByUser.set(device.userId, list);
  }

  let inbox = 0;
  let pending = 0;
  let skipped = 0;

  for (const userId of uniqueUserIds) {
    const prefs = preferences.get(userId);
    if (!prefs || !isFanTypeEnabled(prefs, input.kind)) {
      skipped += 1;
      continue;
    }

    const dedupeKey = input.dedupeKeyForUser(userId);
    const wroteInbox = await recordInAppNotification({
      userId,
      title: input.title,
      body: input.body,
      linkUrl: input.linkUrl,
      dedupeKey,
      inboxType,
    });
    if (wroteInbox) inbox += 1;

    const userDevices = (devicesByUser.get(userId) ?? []).filter(
      (device) => device.platform !== "ios",
    );
    if (userDevices.length === 0) {
      const created = await createDelivery({
        idempotencyKey: inAppIdempotencyKey(dedupeKey),
        user: { connect: { id: userId } },
        match: input.matchId ? { connect: { id: input.matchId } } : undefined,
        notificationType: input.kind,
        status: DELIVERY_STATUS.SKIPPED,
        title: input.title,
        body: input.body,
        linkUrl: input.linkUrl,
        error: DELIVERY_SKIP_REASON.NO_DEVICE,
        sentAt: now,
      });
      if (created === "created") skipped += 1;
      continue;
    }

    const recentSends = await countRecentPushSends(userId, now);
    const quiet = isWithinQuietHours(now);
    const quietUntil = quiet ? nextQuietHoursEnd(now) : null;

    for (const device of userDevices) {
      if (recentSends >= PUSH_RATE_LIMIT_PER_HOUR) {
        const created = await createDelivery({
          idempotencyKey: input.idempotencyKeyForDevice(userId, device.id),
          user: { connect: { id: userId } },
          device: { connect: { id: device.id } },
          match: input.matchId ? { connect: { id: input.matchId } } : undefined,
          notificationType: input.kind,
          status: DELIVERY_STATUS.SKIPPED,
          title: input.title,
          body: input.body,
          linkUrl: input.linkUrl,
          error: DELIVERY_SKIP_REASON.RATE_LIMIT,
          sentAt: now,
        });
        if (created === "created") skipped += 1;
        continue;
      }

      const created = await createDelivery({
        idempotencyKey: input.idempotencyKeyForDevice(userId, device.id),
        user: { connect: { id: userId } },
        device: { connect: { id: device.id } },
        match: input.matchId ? { connect: { id: input.matchId } } : undefined,
        notificationType: input.kind,
        status: dryRun && !quiet ? DELIVERY_STATUS.DRY_RUN : DELIVERY_STATUS.PENDING,
        title: input.title,
        body: input.shortBody ?? input.body,
        linkUrl: input.linkUrl,
        error: dryRun && !quiet ? "dry-run" : quiet ? "quiet_hours" : null,
        nextAttemptAt: quietUntil,
        sentAt: dryRun && !quiet ? now : null,
      });
      if (created === "duplicate") {
        skipped += 1;
        continue;
      }
      if (dryRun && !quiet) skipped += 1;
      else pending += 1;
    }
  }

  return { inbox, pending, skipped };
}

export async function processPendingDeliveries(now = new Date()) {
  const due = await prisma.notificationDelivery.findMany({
    where: {
      status: DELIVERY_STATUS.PENDING,
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
    },
    include: { device: true },
    orderBy: { createdAt: "asc" },
    take: 250,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let dryRun = 0;

  for (const delivery of due) {
    if (isWithinQuietHours(now)) {
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: { nextAttemptAt: nextQuietHoursEnd(now), error: "quiet_hours" },
      });
      skipped += 1;
      continue;
    }

    const recentSends = await countRecentPushSends(delivery.userId, now);
    if (recentSends >= PUSH_RATE_LIMIT_PER_HOUR) {
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: DELIVERY_STATUS.SKIPPED,
          error: DELIVERY_SKIP_REASON.RATE_LIMIT,
          sentAt: now,
          nextAttemptAt: null,
        },
      });
      skipped += 1;
      continue;
    }

    if (!delivery.device || !delivery.device.enabled || delivery.device.revokedAt) {
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: DELIVERY_STATUS.SKIPPED,
          error: DELIVERY_SKIP_REASON.NO_DEVICE,
          sentAt: now,
          nextAttemptAt: null,
        },
      });
      skipped += 1;
      continue;
    }

    const result = await sendFanPush(delivery.device, {
      title: delivery.title ?? "Leonessa",
      body: delivery.body ?? "",
      data: {
        type: delivery.notificationType,
        matchId: delivery.matchId ?? "",
        linkUrl: delivery.linkUrl ?? "",
        deepLink: delivery.matchId ? liveDeepLinkForMatch(delivery.matchId) : "",
      },
    });

    const attemptCount = delivery.attemptCount + 1;

    if (result.ok) {
      const isDryRun = result.messageId.startsWith("dry-run");
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: isDryRun ? DELIVERY_STATUS.DRY_RUN : DELIVERY_STATUS.SENT,
          sentAt: now,
          nextAttemptAt: null,
          error: isDryRun ? "dry-run" : null,
          attemptCount,
        },
      });
      if (isDryRun) dryRun += 1;
      else sent += 1;
      continue;
    }

    if (result.invalidToken) {
      await disablePushDeviceById(delivery.device.id);
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: DELIVERY_STATUS.FAILED,
          error: `${result.errorCode}: ${result.errorMessage}`,
          attemptCount,
          nextAttemptAt: null,
        },
      });
      failed += 1;
      continue;
    }

    if (attemptCount >= MAX_DELIVERY_ATTEMPTS) {
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: DELIVERY_STATUS.FAILED,
          error: `${result.errorCode}: ${result.errorMessage}`,
          attemptCount,
          nextAttemptAt: null,
        },
      });
      failed += 1;
      continue;
    }

    await prisma.notificationDelivery.update({
      where: { id: delivery.id },
      data: {
        status: DELIVERY_STATUS.PENDING,
        error: `${result.errorCode}: ${result.errorMessage}`,
        attemptCount,
        nextAttemptAt: nextRetryAt(attemptCount, now),
      },
    });
    failed += 1;
  }

  return { processed: due.length, sent, failed, skipped, dryRun };
}

/**
 * Sends MATCH_START push to all enabled devices of the given users.
 * Idempotent per device + kickoff minute. Deliveries start PENDING.
 */
export async function notifyMatchStarted(
  match: MatchStartPayload,
  userIds: string[],
  options?: { dryRun?: boolean; now?: Date },
) {
  const uniqueUserIds = [...new Set(userIds)];
  if (uniqueUserIds.length === 0) {
    return { sent: 0, failed: 0, skipped: 0, dryRun: 0 };
  }

  const copy = buildMatchStartCopy(match);
  const enqueued = await enqueueFanNotifications({
    kind: MATCH_START_NOTIFICATION_TYPE,
    userIds: uniqueUserIds,
    title: copy.title,
    body: copy.body,
    shortBody: copy.shortBody,
    linkUrl: copy.linkUrl,
    deepLink: copy.deepLink,
    matchId: match.matchId,
    dedupeKeyForUser: (userId) => kickoffDedupeKey(match.matchId, userId),
    idempotencyKeyForDevice: (_userId, deviceId) =>
      buildMatchStartIdempotencyKeyForDevice(match.matchId, match.startAt, deviceId),
    now: options?.now,
    dryRun: options?.dryRun,
  });
  const processed = await processPendingDeliveries(options?.now);
  logger.info(
    { matchId: match.matchId, enqueued, processed },
    "Match start notifications processed",
  );
  return {
    sent: processed.sent,
    failed: processed.failed,
    skipped: processed.skipped + enqueued.skipped,
    dryRun: processed.dryRun,
  };
}
