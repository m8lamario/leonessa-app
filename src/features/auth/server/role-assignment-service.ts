import "server-only";

import { Prisma, type PrismaClient, type UserRoleType } from "@prisma/client";

import { LEONESSA_CUP_CANONICAL_SLUG } from "@/features/cup/lib/competition-identifiers";
import { coveringAssignmentAllowsScopedWrite } from "@/features/auth/lib/scoped-write";
import {
  actorHasRoleAssignmentManage,
  actorScopedAssignmentCompetitions,
  assertActorMayAssign,
  assertActorMayRevoke,
  assertCanRevokeAdmin,
  assignableRolesFor,
  isAssignableRole,
  type AssignableRole,
} from "@/features/auth/lib/role-assignment-policy";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

import {
  ROLE_AUDIT_RATE_LIMIT,
  ROLE_AUDIT_WINDOW_MS,
  assertAuditRateLimit,
  writeAuditLog,
} from "./audit-service";
import type { AuthorizationPrincipal } from "./principal-service";

type DbClient = PrismaClient;

function nullableEquals(value: string | null) {
  return value === null ? { equals: null } : value;
}

async function schoolHasTeamInCompetition(
  client: Prisma.TransactionClient | DbClient,
  schoolId: string,
  competitionId: string,
) {
  const team = await client.team.findFirst({
    where: { schoolId, competitionId, deletedAt: null },
    select: { id: true },
  });
  return Boolean(team);
}

export async function resolveLeonessaCup(client: DbClient = prisma) {
  const competition = await client.competition.findFirst({
    where: { slug: LEONESSA_CUP_CANONICAL_SLUG, deletedAt: null },
    select: { id: true, name: true, slug: true },
  });
  if (!competition) {
    throw new AppError("NOT_FOUND", "Torneo non trovato.", 404);
  }
  return competition;
}

export async function listAssignableSchools(competitionId: string, client: DbClient = prisma) {
  const teams = await client.team.findMany({
    where: { competitionId, deletedAt: null },
    select: {
      school: { select: { id: true, name: true, shortName: true } },
    },
    orderBy: { school: { shortName: "asc" } },
  });
  const seen = new Set<string>();
  const schools: Array<{ id: string; name: string; shortName: string }> = [];
  for (const team of teams) {
    if (seen.has(team.school.id)) continue;
    seen.add(team.school.id);
    schools.push(team.school);
  }
  return schools;
}

export async function searchUsersForRoleAssignment(query: string, client: DbClient = prisma) {
  const q = query.trim();
  if (q.length < 2) return [];
  return client.user.findMany({
    where: {
      deletedAt: null,
      OR: [
        { email: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { name: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { surname: { contains: q, mode: Prisma.QueryMode.insensitive } },
      ],
    },
    select: {
      id: true,
      name: true,
      surname: true,
      email: true,
      school: { select: { shortName: true } },
    },
    take: 8,
    orderBy: [{ surname: "asc" }, { name: "asc" }],
  });
}

export async function listActiveRoleAssignments(
  principal: AuthorizationPrincipal,
  filters: { role?: UserRoleType | null; competitionId?: string | null } = {},
  client: DbClient = prisma,
) {
  const isAdmin = actorHasRoleAssignmentManage(principal);
  const scopedCompetitions = actorScopedAssignmentCompetitions(principal);
  const allowedRoles: UserRoleType[] = isAdmin
    ? ["ORGANIZER", "STAFF", "SCHOOL_REP", "ADMIN"]
    : ["STAFF", "SCHOOL_REP"];
  const roleFilter = filters.role && allowedRoles.includes(filters.role) ? filters.role : undefined;
  const competitionIds = isAdmin
    ? filters.competitionId
      ? [filters.competitionId]
      : undefined
    : filters.competitionId
      ? scopedCompetitions.filter((id) => id === filters.competitionId)
      : scopedCompetitions;

  if (!isAdmin && (!competitionIds || competitionIds.length === 0)) {
    return [];
  }

  return client.userRole.findMany({
    where: {
      revokedAt: null,
      role: roleFilter ?? { in: allowedRoles },
      ...(competitionIds
        ? {
            OR: [
              { competitionId: { in: competitionIds } },
              ...(isAdmin ? [{ role: "ADMIN" as const, competitionId: null }] : []),
            ],
          }
        : {}),
    },
    select: {
      id: true,
      role: true,
      assignedAt: true,
      competitionId: true,
      schoolId: true,
      user: { select: { id: true, name: true, surname: true, email: true } },
      competition: { select: { id: true, name: true, slug: true } },
      school: { select: { id: true, name: true, shortName: true } },
    },
    orderBy: { assignedAt: "desc" },
    take: 200,
  });
}

export function roleAssignmentPageModel(principal: AuthorizationPrincipal) {
  return {
    isAdmin: actorHasRoleAssignmentManage(principal),
    assignableRoles: assignableRolesFor(principal),
    competitionIds: actorHasRoleAssignmentManage(principal)
      ? null
      : actorScopedAssignmentCompetitions(principal),
  };
}

function assertWriteScope(principal: AuthorizationPrincipal, resource: { competitionId?: string; schoolId?: string }) {
  if (actorHasRoleAssignmentManage(principal)) return;
  if (
    !coveringAssignmentAllowsScopedWrite(principal.assignments, "role.assignment.scoped", resource)
  ) {
    throw new AppError(
      "FORBIDDEN",
      "Puoi assegnare ruoli solo nel torneo che gestisci.",
      403,
    );
  }
}

export async function assignScopedRole(
  input: {
    principal: AuthorizationPrincipal;
    userId: string;
    role: string;
    competitionId: string | null;
    schoolId: string | null;
    requestId?: string;
  },
  client: DbClient = prisma,
) {
  if (!isAssignableRole(input.role)) {
    throw new AppError("BAD_REQUEST", "Ruolo non assegnabile da questa superficie.", 400);
  }
  const role: AssignableRole = input.role;
  const target = {
    role,
    competitionId: role === "ADMIN" ? null : input.competitionId,
    schoolId: role === "SCHOOL_REP" ? input.schoolId : null,
    teamMemberId: null,
    partnerId: null,
  };

  return client.$transaction(
    async (tx) => {
      await assertAuditRateLimit(tx, {
        actorId: input.principal.userId,
        actions: ["ASSIGN_ROLE", "REVOKE_ROLE"],
        windowMs: ROLE_AUDIT_WINDOW_MS,
        limit: ROLE_AUDIT_RATE_LIMIT,
      });

      const user = await tx.user.findFirst({
        where: { id: input.userId, deletedAt: null },
        select: { id: true },
      });
      if (!user) {
        throw new AppError("NOT_FOUND", "Utente non trovato.", 404);
      }

      const schoolOk =
        target.role === "SCHOOL_REP" && target.schoolId && target.competitionId
          ? await schoolHasTeamInCompetition(tx, target.schoolId, target.competitionId)
          : target.role !== "SCHOOL_REP";

      assertWriteScope(input.principal, {
        competitionId: target.competitionId ?? undefined,
        schoolId: target.schoolId ?? undefined,
      });
      assertActorMayAssign(input.principal, target, { schoolHasTeamInCompetition: schoolOk });

      const duplicate = await tx.userRole.findFirst({
        where: {
          userId: user.id,
          role: target.role,
          competitionId: nullableEquals(target.competitionId),
          schoolId: nullableEquals(target.schoolId),
          teamMemberId: nullableEquals(null),
          partnerId: nullableEquals(null),
          revokedAt: null,
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError("CONFLICT", "Assegnazione già attiva.", 409);
      }

      const created = await tx.userRole.create({
        data: {
          userId: user.id,
          role: target.role,
          isPrimary: false,
          assignedById: input.principal.userId,
          competitionId: target.competitionId,
          schoolId: target.schoolId,
        },
        select: { id: true, role: true, userId: true, competitionId: true, schoolId: true },
      });

      await writeAuditLog(
        {
          actorId: input.principal.userId,
          action: "ASSIGN_ROLE",
          entityType: "UserRole",
          entityId: created.id,
          metadata: {
            requestId: input.requestId ?? null,
            targetUserId: user.id,
            role: created.role,
            competitionId: created.competitionId,
            schoolId: created.schoolId,
            before: null,
            after: { revokedAt: null, isPrimary: false },
          },
        },
        tx,
      );

      return created;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export async function revokeRole(
  input: {
    principal: AuthorizationPrincipal;
    assignmentId: string;
    requestId?: string;
  },
  client: DbClient = prisma,
) {
  return client.$transaction(
    async (tx) => {
      await assertAuditRateLimit(tx, {
        actorId: input.principal.userId,
        actions: ["ASSIGN_ROLE", "REVOKE_ROLE"],
        windowMs: ROLE_AUDIT_WINDOW_MS,
        limit: ROLE_AUDIT_RATE_LIMIT,
      });

      const assignment = await tx.userRole.findUnique({
        where: { id: input.assignmentId },
        select: {
          id: true,
          userId: true,
          role: true,
          revokedAt: true,
          competitionId: true,
          schoolId: true,
          teamMemberId: true,
          partnerId: true,
        },
      });
      if (!assignment || assignment.revokedAt) {
        throw new AppError("NOT_FOUND", "Assegnazione non trovata.", 404);
      }

      assertWriteScope(input.principal, {
        competitionId: assignment.competitionId ?? undefined,
        schoolId: assignment.schoolId ?? undefined,
      });
      assertActorMayRevoke(input.principal, {
        role: assignment.role,
        competitionId: assignment.competitionId,
        schoolId: assignment.schoolId,
        teamMemberId: assignment.teamMemberId,
        partnerId: assignment.partnerId,
      });

      if (assignment.role === "ADMIN") {
        const activeAdmins = await tx.userRole.count({
          where: { role: "ADMIN", revokedAt: null },
        });
        assertCanRevokeAdmin(activeAdmins);
      }

      const now = new Date();
      await tx.userRole.update({
        where: { id: assignment.id },
        data: { revokedAt: now },
      });

      await writeAuditLog(
        {
          actorId: input.principal.userId,
          action: "REVOKE_ROLE",
          entityType: "UserRole",
          entityId: assignment.id,
          metadata: {
            requestId: input.requestId ?? null,
            targetUserId: assignment.userId,
            role: assignment.role,
            competitionId: assignment.competitionId,
            schoolId: assignment.schoolId,
            before: { revokedAt: null },
            after: { revokedAt: now.toISOString() },
          },
        },
        tx,
      );

      return { id: assignment.id, revokedAt: now };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
