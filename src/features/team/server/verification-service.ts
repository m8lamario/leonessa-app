import "server-only";

import { Prisma, type PrismaClient } from "@prisma/client";

import {
  REVIEW_AUDIT_RATE_LIMIT,
  REVIEW_AUDIT_WINDOW_MS,
  assertAuditRateLimit,
  writeAuditLog,
} from "@/features/auth/server/audit-service";
import type { ResourceScope } from "@/features/auth/lib/context-resolver";
import { canReviewStaffApplication } from "@/features/auth/lib/role-assignment-policy";
import type { AuthorizationPrincipal } from "@/features/auth/server/principal-service";
import { coveringAssignmentAllowsScopedWrite } from "@/features/auth/lib/scoped-write";
import { LEONESSA_CUP_CANONICAL_SLUG } from "@/features/cup/lib/competition-identifiers";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

type DbClient = PrismaClient;

export type ReviewDecision = "APPROVE" | "REJECT";

function displayName(user: { name: string | null; surname: string | null }) {
  return [user.name, user.surname].filter(Boolean).join(" ").trim() || "Utente";
}

export async function loadTeamForReview(teamId: string, client: DbClient = prisma) {
  const team = await client.team.findFirst({
    where: { id: teamId, deletedAt: null },
    select: {
      id: true,
      schoolId: true,
      competitionId: true,
      name: true,
      school: { select: { name: true, shortName: true } },
      competition: { select: { slug: true } },
    },
  });
  if (!team) {
    throw new AppError("NOT_FOUND", "Squadra non trovata.", 404);
  }
  return team;
}

export function assertReviewWriteScope(principal: AuthorizationPrincipal, resource: ResourceScope) {
  if (
    !coveringAssignmentAllowsScopedWrite(principal.assignments, "team.application.review", resource)
  ) {
    throw new AppError(
      "FORBIDDEN",
      "Serve uno scope di torneo: un'assegnazione globale non basta.",
      403,
    );
  }
}

export async function listVerificationQueue(
  principal: AuthorizationPrincipal,
  client: DbClient = prisma,
) {
  const competition = await client.competition.findFirst({
    where: { slug: LEONESSA_CUP_CANONICAL_SLUG, deletedAt: null },
    select: { id: true, name: true },
  });
  if (!competition) {
    throw new AppError("NOT_FOUND", "Torneo non trovato.", 404);
  }
  assertReviewWriteScope(principal, { competitionId: competition.id });

  const [pending, verified] = await Promise.all([
    client.teamApplication.findMany({
      where: {
        status: "PENDING",
        team: { competitionId: competition.id, deletedAt: null },
      },
      select: {
        id: true,
        kind: true,
        status: true,
        submittedAt: true,
        teamId: true,
        user: { select: { id: true, name: true, surname: true } },
        team: {
          select: {
            id: true,
            name: true,
            school: { select: { shortName: true, name: true } },
          },
        },
      },
      orderBy: { submittedAt: "asc" },
    }),
    client.teamMember.findMany({
      where: {
        isVerifiedPlayer: true,
        leftAt: null,
        role: "PLAYER",
        team: { competitionId: competition.id, deletedAt: null },
      },
      select: {
        id: true,
        teamId: true,
        userId: true,
        jerseyNumber: true,
        user: { select: { id: true, name: true, surname: true } },
        team: {
          select: {
            name: true,
            school: { select: { shortName: true } },
          },
        },
      },
      orderBy: [{ team: { name: "asc" } }, { user: { surname: "asc" } }],
    }),
  ]);

  return {
    competition,
    pending: pending.map((row) => ({
      id: row.id,
      teamId: row.teamId,
      kind: row.kind,
      submittedAt: row.submittedAt.toISOString(),
      userName: displayName(row.user),
      teamName: row.team.name,
      schoolShortName: row.team.school.shortName,
    })),
    verified: verified.map((row) => ({
      id: row.id,
      teamId: row.teamId,
      userId: row.userId,
      userName: row.user ? displayName(row.user) : "Giocatore",
      teamName: row.team.name,
      schoolShortName: row.team.school.shortName,
      jerseyNumber: row.jerseyNumber,
    })),
  };
}

export async function reviewTeamApplication(
  input: {
    principal: AuthorizationPrincipal;
    teamId: string;
    applicationId: string;
    decision: ReviewDecision;
    requestId?: string;
    failAfter?: "application" | "member" | "role";
  },
  client: DbClient = prisma,
) {
  return client.$transaction(
    async (tx) => {
      await assertAuditRateLimit(tx, {
        actorId: input.principal.userId,
        actions: ["UPDATE", "ASSIGN_ROLE", "REVOKE_ROLE"],
        entityTypes: ["TeamApplication", "TeamMember", "UserRole"],
        windowMs: REVIEW_AUDIT_WINDOW_MS,
        limit: REVIEW_AUDIT_RATE_LIMIT,
      });

      const application = await tx.teamApplication.findFirst({
        where: { id: input.applicationId, teamId: input.teamId },
        include: {
          team: {
            select: {
              id: true,
              schoolId: true,
              competitionId: true,
              deletedAt: true,
            },
          },
        },
      });
      if (!application || application.team.deletedAt) {
        throw new AppError("NOT_FOUND", "Candidatura non trovata.", 404);
      }
      if (application.status !== "PENDING") {
        throw new AppError("CONFLICT", "La candidatura non è in attesa.", 409);
      }

      const resource = {
        schoolId: application.team.schoolId,
        competitionId: application.team.competitionId,
      };
      assertReviewWriteScope(input.principal, resource);

      if (application.kind === "STAFF" && !canReviewStaffApplication(input.principal, resource)) {
        throw new AppError("FORBIDDEN", "Solo organizzatore o admin possono approvare lo staff.", 403);
      }

      const now = new Date();
      await tx.teamApplication.update({
        where: { id: application.id },
        data: {
          status: input.decision === "APPROVE" ? "APPROVED" : "REJECTED",
          reviewedAt: now,
          reviewedById: input.principal.userId,
        },
      });

      if (input.failAfter === "application") {
        throw new Error("injected failure");
      }

      if (input.decision === "REJECT") {
        await writeAuditLog(
          {
            actorId: input.principal.userId,
            action: "UPDATE",
            entityType: "TeamApplication",
            entityId: application.id,
            metadata: {
              requestId: input.requestId ?? null,
              decision: "REJECT",
              kind: application.kind,
              userId: application.userId,
              teamId: application.teamId,
              before: { status: "PENDING" },
              after: { status: "REJECTED" },
            },
          },
          tx,
        );
        return { status: "REJECTED" as const, applicationId: application.id };
      }

      if (application.kind === "STAFF") {
        const existingStaff = await tx.userRole.findFirst({
          where: {
            userId: application.userId,
            role: "STAFF",
            competitionId: application.team.competitionId,
            schoolId: { equals: null },
            teamMemberId: { equals: null },
            partnerId: { equals: null },
            revokedAt: null,
          },
          select: { id: true },
        });
        const staffRole =
          existingStaff ??
          (await tx.userRole.create({
            data: {
              userId: application.userId,
              role: "STAFF",
              isPrimary: false,
              assignedById: input.principal.userId,
              competitionId: application.team.competitionId,
            },
            select: { id: true },
          }));
        await writeAuditLog(
          {
            actorId: input.principal.userId,
            action: "UPDATE",
            entityType: "TeamApplication",
            entityId: application.id,
            metadata: {
              requestId: input.requestId ?? null,
              decision: "APPROVE",
              kind: "STAFF",
              userId: application.userId,
              teamId: application.teamId,
              userRoleId: staffRole.id,
              before: { status: "PENDING" },
              after: { status: "APPROVED" },
            },
          },
          tx,
        );
        if (!existingStaff) {
          await writeAuditLog(
            {
              actorId: input.principal.userId,
              action: "ASSIGN_ROLE",
              entityType: "UserRole",
              entityId: staffRole.id,
              metadata: {
                requestId: input.requestId ?? null,
                role: "STAFF",
                targetUserId: application.userId,
                competitionId: application.team.competitionId,
                applicationId: application.id,
              },
            },
            tx,
          );
        }
        return { status: "APPROVED" as const, applicationId: application.id, userRoleId: staffRole.id };
      }

      const existingMember = await tx.teamMember.findUnique({
        where: {
          teamId_userId: { teamId: application.teamId, userId: application.userId },
        },
        select: { id: true },
      });
      const member = existingMember
        ? await tx.teamMember.update({
            where: { id: existingMember.id },
            data: { isVerifiedPlayer: true, leftAt: null, role: "PLAYER" },
            select: { id: true },
          })
        : await tx.teamMember.create({
            data: {
              teamId: application.teamId,
              userId: application.userId,
              role: "PLAYER",
              isVerifiedPlayer: true,
            },
            select: { id: true },
          });

      if (input.failAfter === "member") {
        throw new Error("injected failure");
      }

      const existingPlayerRole = await tx.userRole.findFirst({
        where: {
          userId: application.userId,
          role: "PLAYER",
          teamMemberId: member.id,
          revokedAt: null,
        },
        select: { id: true },
      });
      const playerRole =
        existingPlayerRole ??
        (await tx.userRole.create({
          data: {
            userId: application.userId,
            role: "PLAYER",
            isPrimary: false,
            assignedById: input.principal.userId,
            teamMemberId: member.id,
            schoolId: application.team.schoolId,
            competitionId: application.team.competitionId,
          },
          select: { id: true },
        }));

      if (input.failAfter === "role") {
        throw new Error("injected failure");
      }

      await writeAuditLog(
        {
          actorId: input.principal.userId,
          action: "UPDATE",
          entityType: "TeamMember",
          entityId: member.id,
          metadata: {
            requestId: input.requestId ?? null,
            verified: true,
            applicationId: application.id,
            userRoleId: playerRole.id,
            before: { isVerifiedPlayer: false },
            after: { isVerifiedPlayer: true },
          },
        },
        tx,
      );
      await writeAuditLog(
        {
          actorId: input.principal.userId,
          action: "UPDATE",
          entityType: "TeamApplication",
          entityId: application.id,
          metadata: {
            requestId: input.requestId ?? null,
            decision: "APPROVE",
            kind: "PLAYER",
            userId: application.userId,
            teamId: application.teamId,
            teamMemberId: member.id,
            userRoleId: playerRole.id,
          },
        },
        tx,
      );
      if (!existingPlayerRole) {
        await writeAuditLog(
          {
            actorId: input.principal.userId,
            action: "ASSIGN_ROLE",
            entityType: "UserRole",
            entityId: playerRole.id,
            metadata: {
              requestId: input.requestId ?? null,
              role: "PLAYER",
              targetUserId: application.userId,
              teamMemberId: member.id,
              applicationId: application.id,
            },
          },
          tx,
        );
      }

      return {
        status: "APPROVED" as const,
        applicationId: application.id,
        teamMemberId: member.id,
        userRoleId: playerRole.id,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export async function revokePlayerVerification(
  input: {
    principal: AuthorizationPrincipal;
    teamId: string;
    teamMemberId: string;
    requestId?: string;
  },
  client: DbClient = prisma,
) {
  return client.$transaction(
    async (tx) => {
      await assertAuditRateLimit(tx, {
        actorId: input.principal.userId,
        actions: ["UPDATE", "ASSIGN_ROLE", "REVOKE_ROLE"],
        entityTypes: ["TeamApplication", "TeamMember", "UserRole"],
        windowMs: REVIEW_AUDIT_WINDOW_MS,
        limit: REVIEW_AUDIT_RATE_LIMIT,
      });

      const member = await tx.teamMember.findFirst({
        where: { id: input.teamMemberId, teamId: input.teamId },
        include: {
          team: { select: { schoolId: true, competitionId: true, deletedAt: true } },
        },
      });
      if (!member || member.team.deletedAt) {
        throw new AppError("NOT_FOUND", "Giocatore non trovato.", 404);
      }
      assertReviewWriteScope(input.principal, {
        schoolId: member.team.schoolId,
        competitionId: member.team.competitionId,
      });

      const now = new Date();
      await tx.teamMember.update({
        where: { id: member.id },
        data: { isVerifiedPlayer: false },
      });

      const playerRoles = await tx.userRole.findMany({
        where: { teamMemberId: member.id, role: "PLAYER", revokedAt: null },
        select: { id: true, userId: true },
      });
      if (playerRoles.length > 0) {
        await tx.userRole.updateMany({
          where: { id: { in: playerRoles.map((row) => row.id) } },
          data: { revokedAt: now },
        });
      }

      await writeAuditLog(
        {
          actorId: input.principal.userId,
          action: "UPDATE",
          entityType: "TeamMember",
          entityId: member.id,
          metadata: {
            requestId: input.requestId ?? null,
            verified: false,
            before: { isVerifiedPlayer: true },
            after: { isVerifiedPlayer: false },
          },
        },
        tx,
      );
      for (const row of playerRoles) {
        await writeAuditLog(
          {
            actorId: input.principal.userId,
            action: "REVOKE_ROLE",
            entityType: "UserRole",
            entityId: row.id,
            metadata: {
              requestId: input.requestId ?? null,
              role: "PLAYER",
              targetUserId: row.userId,
              teamMemberId: member.id,
            },
          },
          tx,
        );
      }

      return { teamMemberId: member.id, revokedAt: now };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
