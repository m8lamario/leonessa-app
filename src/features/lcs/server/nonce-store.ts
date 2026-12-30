import "server-only";

import { Prisma } from "@prisma/client";

import { HMAC_NONCE_TTL_SECONDS } from "@/features/lcs/lib/hmac";
import { prisma } from "@/lib/prisma";

export async function rememberReplayNonce(nonce: string, purpose: string, now = new Date()) {
  const expiresAt = new Date(now.getTime() + HMAC_NONCE_TTL_SECONDS * 1000);
  try {
    await prisma.lcsReplayNonce.create({
      data: { nonce: `${purpose}:${nonce}`, purpose, expiresAt },
    });
    return "ok" as const;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return "replay" as const;
    }
    throw error;
  }
}

export async function findProcessedWebhook(eventId: string) {
  return prisma.lcsWebhookEvent.findUnique({
    where: { eventId },
    select: { eventId: true, kind: true },
  });
}

export async function markWebhookProcessed(input: {
  eventId: string;
  source: string;
  kind: string;
  aggregateId?: string | null;
  sourceVersion?: number | null;
}) {
  try {
    await prisma.lcsWebhookEvent.create({
      data: {
        eventId: input.eventId,
        source: input.source,
        kind: input.kind,
        aggregateId: input.aggregateId ?? null,
        sourceVersion: input.sourceVersion ?? null,
      },
    });
    return "created" as const;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return "duplicate" as const;
    }
    throw error;
  }
}
