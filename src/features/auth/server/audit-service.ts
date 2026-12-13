import type { AuditAction, Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

type AuditWriter = {
  auditLog: {
    create: (args: Prisma.AuditLogCreateArgs) => Promise<unknown>;
  };
};

type AuditCounter = {
  auditLog: {
    count: (args: Prisma.AuditLogCountArgs) => Promise<number>;
  };
};

export const ROLE_AUDIT_RATE_LIMIT = 30;
export const ROLE_AUDIT_WINDOW_MS = 60 * 60 * 1000;
export const REVIEW_AUDIT_RATE_LIMIT = 60;
export const REVIEW_AUDIT_WINDOW_MS = 60 * 60 * 1000;

export async function writeAuditLog(
  input: {
    actorId?: string | null;
    action: Prisma.AuditLogCreateInput["action"];
    entityType: string;
    entityId: string;
    metadata?: Prisma.InputJsonValue;
  },
  client: AuditWriter = prisma,
) {
  await client.auditLog.create({
    data: {
      actorId: input.actorId ?? undefined,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: input.metadata,
    },
  });
}

export async function assertAuditRateLimit(
  client: AuditCounter,
  input: {
    actorId: string;
    actions: AuditAction[];
    entityTypes?: string[];
    windowMs: number;
    limit: number;
    now?: Date;
  },
) {
  const now = input.now ?? new Date();
  const count = await client.auditLog.count({
    where: {
      actorId: input.actorId,
      action: { in: input.actions },
      ...(input.entityTypes ? { entityType: { in: input.entityTypes } } : {}),
      createdAt: { gte: new Date(now.getTime() - input.windowMs) },
    },
  });
  if (count >= input.limit) {
    throw new AppError("RATE_LIMITED", "Troppe azioni, riprova più tardi.", 429);
  }
}
