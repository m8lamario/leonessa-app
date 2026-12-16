import "server-only";

import type { Prisma } from "@prisma/client";

import { assertAuditRateLimit } from "@/features/auth/server/audit-service";

import {
  SPONSOR_ADMIN_AUDIT_ACTIONS,
  SPONSOR_ADMIN_AUDIT_ENTITY_TYPES,
  SPONSOR_ADMIN_AUDIT_RATE_LIMIT,
  SPONSOR_ADMIN_AUDIT_WINDOW_MS,
} from "../lib/audit-rate";

export {
  SPONSOR_ADMIN_AUDIT_ACTIONS,
  SPONSOR_ADMIN_AUDIT_ENTITY_TYPES,
  SPONSOR_ADMIN_AUDIT_RATE_LIMIT,
  SPONSOR_ADMIN_AUDIT_WINDOW_MS,
};

export async function assertSponsorAdminAuditRateLimit(
  client: Prisma.TransactionClient,
  actorId: string,
  now: Date,
) {
  await assertAuditRateLimit(client, {
    actorId,
    actions: [...SPONSOR_ADMIN_AUDIT_ACTIONS],
    entityTypes: [...SPONSOR_ADMIN_AUDIT_ENTITY_TYPES],
    windowMs: SPONSOR_ADMIN_AUDIT_WINDOW_MS,
    limit: SPONSOR_ADMIN_AUDIT_RATE_LIMIT,
    now,
  });
}
