import "server-only";

import type { Prisma, RewardEventKind } from "@prisma/client";

import { prisma } from "@/lib/prisma";

type TransactionClient = Prisma.TransactionClient;

export type RewardEventRecord = {
  id: string;
  kind: RewardEventKind;
  xpDelta: number;
  lpDelta: number;
  levelFrom: number | null;
  levelTo: number | null;
  title: string;
  sourceKey: string | null;
  createdAt: Date;
};

export async function recordRewardEventInTransaction(
  transaction: TransactionClient,
  input: {
    userId: string;
    kind: RewardEventKind;
    xpDelta?: number;
    lpDelta?: number;
    levelFrom?: number | null;
    levelTo?: number | null;
    title: string;
    sourceKey?: string | null;
    idempotencyKey: string;
  },
): Promise<{ applied: boolean; event: RewardEventRecord }> {
  const existing = await transaction.rewardEvent.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: {
      id: true,
      kind: true,
      xpDelta: true,
      lpDelta: true,
      levelFrom: true,
      levelTo: true,
      title: true,
      sourceKey: true,
      createdAt: true,
    },
  });

  if (existing) {
    return { applied: false, event: existing };
  }

  const event = await transaction.rewardEvent.create({
    data: {
      userId: input.userId,
      kind: input.kind,
      xpDelta: input.xpDelta ?? 0,
      lpDelta: input.lpDelta ?? 0,
      levelFrom: input.levelFrom ?? null,
      levelTo: input.levelTo ?? null,
      title: input.title,
      sourceKey: input.sourceKey ?? null,
      idempotencyKey: input.idempotencyKey,
    },
    select: {
      id: true,
      kind: true,
      xpDelta: true,
      lpDelta: true,
      levelFrom: true,
      levelTo: true,
      title: true,
      sourceKey: true,
      createdAt: true,
    },
  });

  return { applied: true, event };
}

export async function getUnreadRewardEvents(userId: string, limit = 8) {
  return prisma.rewardEvent.findMany({
    where: { userId, readAt: null },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: {
      id: true,
      kind: true,
      xpDelta: true,
      lpDelta: true,
      levelFrom: true,
      levelTo: true,
      title: true,
      sourceKey: true,
      createdAt: true,
    },
  });
}

export async function markRewardEventsRead(userId: string, ids: string[]) {
  if (ids.length === 0) return { count: 0 };
  const result = await prisma.rewardEvent.updateMany({
    where: { userId, id: { in: ids }, readAt: null },
    data: { readAt: new Date() },
  });
  return { count: result.count };
}
