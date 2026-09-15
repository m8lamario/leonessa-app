import "server-only";

import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import { contextHomePath, isAssignmentEligible } from "../lib/context-resolver";
import { writeAuditLog } from "./audit-service";
import { getAuthorizedContexts, resolvePrincipal } from "./principal-service";

const switchContextSchema = z.object({
  assignmentId: z.string().uuid(),
});

export async function listAccountContexts(userId: string) {
  const principal = await resolvePrincipal(userId);
  if (!principal) {
    throw new AppError("UNAUTHORIZED", "Utente non disponibile.", 401);
  }

  const preferred = await prisma.activeContextPreference.findUnique({
    where: { userId },
    select: { userRoleId: true },
  });

  if (preferred && preferred.userRoleId !== principal.activeAssignment.id) {
    await prisma.activeContextPreference.update({
      where: { userId },
      data: { userRoleId: principal.activeAssignment.id },
    });
  }

  const contexts = await getAuthorizedContexts(userId);
  if (!contexts) {
    throw new AppError("UNAUTHORIZED", "Utente non disponibile.", 401);
  }
  return contexts;
}

export async function switchAccountContext(userId: string, input: unknown) {
  const parsed = switchContextSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError("BAD_REQUEST", "Assegnazione non valida.", 400);
  }

  const principal = await resolvePrincipal(userId);
  if (!principal) {
    throw new AppError("UNAUTHORIZED", "Utente non disponibile.", 401);
  }

  const assignment = principal.assignments.find((item) => item.id === parsed.data.assignmentId);
  if (!assignment || !isAssignmentEligible(assignment)) {
    throw new AppError("FORBIDDEN", "Contesto non disponibile.", 403);
  }

  await prisma.activeContextPreference.upsert({
    where: { userId },
    create: { userId, userRoleId: assignment.id },
    update: { userRoleId: assignment.id },
  });

  await writeAuditLog({
    actorId: userId,
    action: "SWITCH_CONTEXT",
    entityType: "UserRole",
    entityId: assignment.id,
    metadata: {
      previousAssignmentId: principal.activeAssignment.id,
      role: assignment.role,
    },
  });

  const next = await getAuthorizedContexts(userId);
  if (!next) {
    throw new AppError("UNAUTHORIZED", "Utente non disponibile.", 401);
  }

  return {
    ...next,
    homePath: contextHomePath(next.activeRole),
  };
}
