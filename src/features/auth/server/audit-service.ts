import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

type AuditClient = {
  auditLog: {
    create: (args: Prisma.AuditLogCreateArgs) => Promise<unknown>;
  };
};

export async function writeAuditLog(
  input: {
    actorId?: string | null;
    action: Prisma.AuditLogCreateInput["action"];
    entityType: string;
    entityId: string;
    metadata?: Prisma.InputJsonValue;
  },
  client: AuditClient = prisma,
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
