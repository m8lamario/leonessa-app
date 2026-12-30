import "server-only";

import { createHash } from "node:crypto";

import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";

import { coveringAssignmentAllowsScopedWrite } from "@/features/auth/lib/scoped-write";
import {
  REVIEW_AUDIT_RATE_LIMIT,
  REVIEW_AUDIT_WINDOW_MS,
  assertAuditRateLimit,
  writeAuditLog,
} from "@/features/auth/server/audit-service";
import type { AuthorizationPrincipal } from "@/features/auth/server/principal-service";
import { LEONESSA_CUP_CANONICAL_SLUG } from "@/features/cup/lib/competition-identifiers";
import { isLcsRosterS2SEnabled } from "@/features/lcs/lib/flags";
import { LCS_IDENTITY_SELECT } from "@/features/lcs/lib/identity";
import { teamMemberDisplayName } from "@/features/team/lib/display-name";
import { maskEmail } from "@/features/team/lib/mask-email";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

type Db = PrismaClient;

const placeholderSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  jerseyNumber: z.number().int().min(1).max(99).nullable().optional(),
});

export const ROSTER_LINK_GENERIC_MESSAGE =
  "Se l'indirizzo corrisponde a un utente della tua scuola, la richiesta di verifica è stata inviata.";
export const ROSTER_LINK_RATE_LIMIT = 20;
export const ROSTER_LINK_WINDOW_MS = 60 * 60 * 1000;

function hashEmail(email: string) {
  return createHash("sha256").update(email).digest("hex");
}

function normalizeRosterEmail(email: string) {
  return email.trim().toLowerCase();
}

function assertRosterWrite(
  principal: AuthorizationPrincipal,
  resource: { schoolId: string; competitionId: string },
) {
  if (!coveringAssignmentAllowsScopedWrite(principal.assignments, "team.roster.manage", resource)) {
    throw new AppError(
      "FORBIDDEN",
      "Serve uno scope di scuola: un'assegnazione globale non basta.",
      403,
    );
  }
}

export async function resolveRepresentativeTeam(principal: AuthorizationPrincipal, client: Db = prisma) {
  const competition = await client.competition.findFirst({
    where: { slug: LEONESSA_CUP_CANONICAL_SLUG, deletedAt: null },
    select: { id: true, name: true },
  });
  if (!competition) {
    throw new AppError("NOT_FOUND", "Torneo non trovato.", 404);
  }
  const schoolId =
    principal.activeAssignment.scope.schoolId ?? principal.user.schoolId ?? null;
  if (!schoolId) {
    throw new AppError("FORBIDDEN", "Nessuna scuola associata a questo contesto.", 403);
  }
  assertRosterWrite(principal, { schoolId, competitionId: competition.id });
  const team = await client.team.findFirst({
    where: { schoolId, competitionId: competition.id, deletedAt: null },
    select: {
      id: true,
      name: true,
      schoolId: true,
      competitionId: true,
      externalTeamId: true,
      school: { select: { name: true, shortName: true } },
    },
  });
  if (!team) {
    throw new AppError("NOT_FOUND", "Squadra della scuola non trovata in questo torneo.", 404);
  }
  return { competition, team };
}

export function isRepresentativeRosterLocked(team: { externalTeamId?: string | null }) {
  return isLcsRosterS2SEnabled() && Boolean(team.externalTeamId);
}

const ROSTER_LOCKED_MESSAGE =
  "Rosa ufficiale gestita su Piattaforma LCS / LegaCalcioStudenti. Aggiunta e rimozione non sono disponibili.";

export async function getRepresentativeRoster(principal: AuthorizationPrincipal, client: Db = prisma) {
  const { competition, team } = await resolveRepresentativeTeam(principal, client);
  const [members, pending] = await Promise.all([
    client.teamMember.findMany({
      where: { teamId: team.id, leftAt: null, role: "PLAYER" },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        jerseyNumber: true,
        userId: true,
        isVerifiedPlayer: true,
        user: { select: { name: true, surname: true, email: true } },
        team: { select: { school: { select: { shortName: true, name: true } } } },
        ...LCS_IDENTITY_SELECT,
      },
      orderBy: [{ jerseyNumber: "asc" }, { lastName: "asc" }],
    }),
    client.teamApplication.findMany({
      where: { teamId: team.id, kind: "PLAYER", status: "PENDING" },
      select: {
        id: true,
        userId: true,
        submittedAt: true,
        user: { select: { name: true, surname: true } },
      },
      orderBy: { submittedAt: "asc" },
    }),
  ]);
  return {
    competition,
    team,
    members: members.map((row) => ({
      id: row.id,
      name: teamMemberDisplayName(row),
      jerseyNumber: row.jerseyNumber,
      userId: row.userId,
      isPlaceholder: row.userId == null,
      isVerifiedPlayer: row.isVerifiedPlayer,
      email: row.user?.email ? maskEmail(row.user.email) : null,
    })),
    pending: pending.map((row) => ({
      id: row.id,
      userId: row.userId,
      name: teamMemberDisplayName({ user: row.user }),
      submittedAt: row.submittedAt.toISOString(),
    })),
    rosterLocked: isRepresentativeRosterLocked(team),
  };
}

export async function addPlaceholderPlayer(
  input: {
    principal: AuthorizationPrincipal;
    firstName: string;
    lastName: string;
    jerseyNumber?: number | null;
    requestId?: string;
  },
  client: Db = prisma,
) {
  const body = placeholderSchema.parse({
    firstName: input.firstName,
    lastName: input.lastName,
    jerseyNumber: input.jerseyNumber ?? null,
  });
  const { team } = await resolveRepresentativeTeam(input.principal, client);
  if (isRepresentativeRosterLocked(team)) {
    throw new AppError("FORBIDDEN", ROSTER_LOCKED_MESSAGE, 403);
  }
  return client.$transaction(async (tx) => {
    await assertAuditRateLimit(tx, {
      actorId: input.principal.userId,
      actions: ["CREATE", "UPDATE"],
      entityTypes: ["TeamMember"],
      windowMs: REVIEW_AUDIT_WINDOW_MS,
      limit: REVIEW_AUDIT_RATE_LIMIT,
    });
    if (body.jerseyNumber != null) {
      const taken = await tx.teamMember.findFirst({
        where: { teamId: team.id, jerseyNumber: body.jerseyNumber },
        select: { id: true },
      });
      if (taken) {
        throw new AppError("CONFLICT", "Numero di maglia già usato in questa squadra.", 409);
      }
    }
    const member = await tx.teamMember.create({
      data: {
        teamId: team.id,
        userId: null,
        firstName: body.firstName,
        lastName: body.lastName,
        jerseyNumber: body.jerseyNumber ?? null,
        role: "PLAYER",
        isVerifiedPlayer: false,
      },
      select: { id: true },
    });
    await writeAuditLog(
      {
        actorId: input.principal.userId,
        action: "CREATE",
        entityType: "TeamMember",
        entityId: member.id,
        metadata: {
          requestId: input.requestId ?? null,
          placeholder: true,
          teamId: team.id,
        },
      },
      tx,
    );
    return { memberId: member.id };
  });
}

async function assertRosterLinkRateLimit(
  tx: Prisma.TransactionClient,
  actorId: string,
  now: Date,
) {
  const count = await tx.auditLog.count({
    where: {
      actorId,
      action: "UPDATE",
      entityType: "TeamMember",
      createdAt: { gte: new Date(now.getTime() - ROSTER_LINK_WINDOW_MS) },
      metadata: { path: ["attempt"], equals: true },
    },
  });
  if (count >= ROSTER_LINK_RATE_LIMIT) {
    throw new AppError("RATE_LIMITED", "Troppe azioni, riprova più tardi.", 429);
  }
}

export async function linkPlaceholderToUser(
  input: {
    principal: AuthorizationPrincipal;
    memberId: string;
    email: string;
    requestId?: string;
    now?: Date;
  },
  client: Db = prisma,
) {
  const email = normalizeRosterEmail(input.email);
  const now = input.now ?? new Date();
  const { team } = await resolveRepresentativeTeam(input.principal, client);
  return client.$transaction(async (tx) => {
    const member = await tx.teamMember.findFirst({
      where: { id: input.memberId, teamId: team.id, leftAt: null },
      select: { id: true, userId: true },
    });
    if (!member) {
      throw new AppError("NOT_FOUND", "Giocatore non trovato.", 404);
    }

    await assertRosterLinkRateLimit(tx, input.principal.userId, now);

    const user = await tx.user.findFirst({
      where: { email, deletedAt: null, schoolId: team.schoolId },
      select: { id: true },
    });

    let matched = false;
    if (user && (!member.userId || member.userId === user.id)) {
      const other = await tx.teamMember.findFirst({
        where: { teamId: team.id, userId: user.id, id: { not: member.id }, leftAt: null },
        select: { id: true },
      });
      if (!other) {
        const existing = await tx.teamApplication.findUnique({
          where: { teamId_userId_kind: { teamId: team.id, userId: user.id, kind: "PLAYER" } },
        });
        if (!existing || existing.status === "REJECTED" || existing.status === "PENDING") {
          await tx.teamMember.update({
            where: { id: member.id },
            data: { userId: user.id },
          });
          if (!existing) {
            await tx.teamApplication.create({
              data: { teamId: team.id, userId: user.id, kind: "PLAYER", status: "PENDING" },
            });
          } else if (existing.status === "REJECTED") {
            await tx.teamApplication.update({
              where: { id: existing.id },
              data: { status: "PENDING", reviewedAt: null, reviewedById: null, submittedAt: now },
            });
          }
          matched = true;
        }
      }
    }

    await writeAuditLog(
      {
        actorId: input.principal.userId,
        action: "UPDATE",
        entityType: "TeamMember",
        entityId: member.id,
        metadata: {
          requestId: input.requestId ?? null,
          attempt: true,
          matched,
          teamId: team.id,
          emailHash: hashEmail(email),
        },
      },
      tx,
    );
    return { message: ROSTER_LINK_GENERIC_MESSAGE };
  });
}

export async function removeRosterMember(
  input: { principal: AuthorizationPrincipal; memberId: string; requestId?: string },
  client: Db = prisma,
) {
  const { team } = await resolveRepresentativeTeam(input.principal, client);
  if (isRepresentativeRosterLocked(team)) {
    throw new AppError("FORBIDDEN", ROSTER_LOCKED_MESSAGE, 403);
  }
  return client.$transaction(async (tx) => {
    await assertAuditRateLimit(tx, {
      actorId: input.principal.userId,
      actions: ["UPDATE"],
      entityTypes: ["TeamMember"],
      windowMs: REVIEW_AUDIT_WINDOW_MS,
      limit: REVIEW_AUDIT_RATE_LIMIT,
    });
    const member = await tx.teamMember.findFirst({
      where: { id: input.memberId, teamId: team.id, leftAt: null },
      select: { id: true },
    });
    if (!member) {
      throw new AppError("NOT_FOUND", "Giocatore non trovato.", 404);
    }
    await tx.teamMember.update({
      where: { id: member.id },
      data: { leftAt: new Date() },
    });
    await writeAuditLog(
      {
        actorId: input.principal.userId,
        action: "UPDATE",
        entityType: "TeamMember",
        entityId: member.id,
        metadata: { requestId: input.requestId ?? null, left: true, teamId: team.id },
      },
      tx,
    );
    return { memberId: member.id };
  });
}

export { Prisma };
