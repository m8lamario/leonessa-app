import "server-only";

import { Prisma } from "@prisma/client";

import { writeAuditLog } from "@/features/auth/server/audit-service";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import {
  FANTA_MARKET_NOTIFICATION_TYPE,
  MATCH_GOAL_NOTIFICATION_TYPE,
  MATCH_RESULT_NOTIFICATION_TYPE,
  MATCH_START_NOTIFICATION_TYPE,
  MVP_MATCH_NOTIFICATION_TYPE,
  PREDICTION_DEADLINE_NOTIFICATION_TYPE,
  WEEKLY_PLAYER_NOTIFICATION_TYPE,
  type FanNotificationType,
} from "../constants";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferenceValues,
} from "../lib/preferences";

export { DEFAULT_NOTIFICATION_PREFERENCES, type NotificationPreferenceValues };

const PREFERENCE_KEYS = [
  "pushKickoff",
  "pushGoals",
  "pushResults",
  "pushMarket",
  "pushDeadlines",
] as const;

export function preferenceKeyForType(type: FanNotificationType): keyof NotificationPreferenceValues {
  switch (type) {
    case MATCH_START_NOTIFICATION_TYPE:
      return "pushKickoff";
    case MATCH_GOAL_NOTIFICATION_TYPE:
      return "pushGoals";
    case MATCH_RESULT_NOTIFICATION_TYPE:
      return "pushResults";
    case FANTA_MARKET_NOTIFICATION_TYPE:
      return "pushMarket";
    case PREDICTION_DEADLINE_NOTIFICATION_TYPE:
      return "pushDeadlines";
    case WEEKLY_PLAYER_NOTIFICATION_TYPE:
    case MVP_MATCH_NOTIFICATION_TYPE:
      return "pushResults";
    default: {
      const exhaustive: never = type;
      return exhaustive;
    }
  }
}

export function isFanTypeEnabled(
  preferences: NotificationPreferenceValues,
  type: FanNotificationType,
): boolean {
  return preferences[preferenceKeyForType(type)];
}

export async function getNotificationPreferences(
  userId: string,
): Promise<NotificationPreferenceValues> {
  const row = await prisma.notificationPreference.findUnique({
    where: { userId },
    select: {
      pushKickoff: true,
      pushGoals: true,
      pushResults: true,
      pushMarket: true,
      pushDeadlines: true,
    },
  });
  return row ?? { ...DEFAULT_NOTIFICATION_PREFERENCES };
}

export async function getNotificationPreferencesForUsers(userIds: string[]) {
  if (userIds.length === 0) {
    return new Map<string, NotificationPreferenceValues>();
  }
  const rows = await prisma.notificationPreference.findMany({
    where: { userId: { in: userIds } },
    select: {
      userId: true,
      pushKickoff: true,
      pushGoals: true,
      pushResults: true,
      pushMarket: true,
      pushDeadlines: true,
    },
  });
  const map = new Map<string, NotificationPreferenceValues>();
  for (const userId of userIds) {
    map.set(userId, { ...DEFAULT_NOTIFICATION_PREFERENCES });
  }
  for (const row of rows) {
    map.set(row.userId, {
      pushKickoff: row.pushKickoff,
      pushGoals: row.pushGoals,
      pushResults: row.pushResults,
      pushMarket: row.pushMarket,
      pushDeadlines: row.pushDeadlines,
    });
  }
  return map;
}

export async function upsertNotificationPreferences(
  userId: string,
  patch: Partial<NotificationPreferenceValues>,
) {
  const data: Partial<NotificationPreferenceValues> = {};
  for (const key of PREFERENCE_KEYS) {
    if (typeof patch[key] === "boolean") {
      data[key] = patch[key];
    }
  }
  if (Object.keys(data).length === 0) {
    throw new AppError("BAD_REQUEST", "Nessuna preferenza da aggiornare.", 400);
  }

  const existing = await prisma.notificationPreference.findUnique({
    where: { userId },
    select: { id: true },
  });

  const saved = existing
    ? await prisma.notificationPreference.update({
        where: { userId },
        data,
      })
    : await prisma.notificationPreference.create({
        data: {
          userId,
          ...DEFAULT_NOTIFICATION_PREFERENCES,
          ...data,
        },
      });

  await writeAuditLog({
    actorId: userId,
    action: "UPDATE",
    entityType: "NotificationPreference",
    entityId: saved.id,
    metadata: { fields: Object.keys(data) } satisfies Prisma.InputJsonValue,
  });

  return {
    pushKickoff: saved.pushKickoff,
    pushGoals: saved.pushGoals,
    pushResults: saved.pushResults,
    pushMarket: saved.pushMarket,
    pushDeadlines: saved.pushDeadlines,
  };
}
