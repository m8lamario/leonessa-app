import "server-only";

import type { UserRoleType } from "@prisma/client";

import type { PermissionKey } from "../lib/permission-catalog";
import { isPermissionKey } from "../lib/permission-catalog";
import {
  assignmentCoversResource,
  contextHomePath,
  isAssignmentEligible,
  isPlayerMembershipActive,
  resolveActiveAssignment,
  type AssignmentScope,
  type EligibleAssignment,
  type ResourceScope,
} from "../lib/context-resolver";
import { mergeAssignmentPermissions, permissionSatisfied, type PermissionOverride } from "../lib/permission-merge";
import { ROLE_LABELS } from "../lib/role-labels";
import { prisma } from "@/lib/prisma";
import type { ApplicationRole } from "@/types/auth";
import { AppError } from "@/utils/errors";

import { seedPermissionCatalog } from "./permission-seed";

export type { ResourceScope };

export type AssignmentPermissions = EligibleAssignment & {
  permissions: Set<PermissionKey>;
  label: string;
  scopeLabel: string | null;
};

export type AuthorizationPrincipal = {
  userId: string;
  user: AuthenticatedUserRecord;
  activeAssignment: AssignmentPermissions;
  assignments: AssignmentPermissions[];
};

export type AuthenticatedUserRecord = {
  id: string;
  deletedAt: Date | null;
  email: string;
  emailVerified: Date | null;
  instagram: string | null;
  name: string | null;
  surname: string | null;
  schoolId: string | null;
  roles: Array<{ id: string; role: ApplicationRole; isPrimary: boolean }>;
  school: { id: string; name: string; shortName: string; logoUrl: string | null } | null;
};

let catalogPromise: Promise<void> | null = null;

export async function ensurePermissionCatalogReady() {
  if (!catalogPromise) {
    catalogPromise = seedPermissionCatalog(prisma).catch((error) => {
      catalogPromise = null;
      throw error;
    });
  }
  await catalogPromise;
}

function toPermissionKey(key: string): PermissionKey | null {
  return isPermissionKey(key) ? key : null;
}

function scopeFromRole(role: {
  competitionId: string | null;
  schoolId: string | null;
  teamMemberId: string | null;
  partnerId: string | null;
}): AssignmentScope {
  return {
    competitionId: role.competitionId,
    schoolId: role.schoolId,
    teamMemberId: role.teamMemberId,
    partnerId: role.partnerId,
  };
}

function scopeLabel(role: {
  role: UserRoleType;
  competition: { name: string; deletedAt: Date | null } | null;
  school: { name: string; shortName: string; deletedAt: Date | null } | null;
  teamMember: {
    leftAt: Date | null;
    team: { name: string; school: { shortName: string } };
  } | null;
  partner: { name: string; deletedAt: Date | null } | null;
}): string | null {
  if (role.role === "PLAYER") return role.teamMember?.team.school.shortName ?? role.teamMember?.team.name ?? null;
  if (role.role === "SCHOOL_REP") return role.school?.shortName ?? role.school?.name ?? null;
  if (role.role === "STAFF" || role.role === "ORGANIZER") return role.competition?.name ?? null;
  if (role.partner) return role.partner.name;
  return null;
}

export async function resolvePrincipal(userId: string): Promise<AuthorizationPrincipal | null> {
  await ensurePermissionCatalogReady();

  const [user, roleDefaults] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        deletedAt: true,
        email: true,
        emailVerified: true,
        instagram: true,
        name: true,
        surname: true,
        schoolId: true,
        school: { select: { id: true, name: true, shortName: true, logoUrl: true } },
        activeContextPreference: { select: { userRoleId: true } },
        roles: {
          where: { revokedAt: null },
          orderBy: { assignedAt: "asc" },
          include: {
            capabilityOverrides: {
              include: { permission: { select: { key: true, active: true } } },
            },
            competition: { select: { id: true, name: true, deletedAt: true } },
            school: { select: { id: true, name: true, shortName: true, deletedAt: true } },
            teamMember: {
              select: {
                id: true,
                leftAt: true,
                role: true,
                isVerifiedPlayer: true,
                team: { select: { name: true, school: { select: { shortName: true } } } },
              },
            },
            partner: { select: { id: true, name: true, deletedAt: true } },
          },
        },
      },
    }),
    prisma.rolePermission.findMany({
      include: { permission: { select: { key: true, active: true } } },
    }),
  ]);

  if (!user || user.deletedAt) return null;

  const defaultsByRole = new Map<UserRoleType, PermissionKey[]>();
  for (const row of roleDefaults) {
    if (!row.permission.active) continue;
    const key = toPermissionKey(row.permission.key);
    if (!key) continue;
    const list = defaultsByRole.get(row.role) ?? [];
    list.push(key);
    defaultsByRole.set(row.role, list);
  }

  const assignments: AssignmentPermissions[] = user.roles.map((role) => {
    const overrides: PermissionOverride[] = role.capabilityOverrides.flatMap((override) => {
      if (!override.permission.active) return [];
      const key = toPermissionKey(override.permission.key);
      if (!key) return [];
      return [{ key, effect: override.effect }];
    });
    const eligible: EligibleAssignment = {
      id: role.id,
      role: role.role,
      isPrimary: role.isPrimary,
      revokedAt: role.revokedAt,
      scope: scopeFromRole(role),
      teamMemberActive:
        role.role !== "PLAYER" ||
        isPlayerMembershipActive({
          teamMemberId: role.teamMemberId,
          leftAt: role.teamMember?.leftAt,
          memberRole: role.teamMember?.role,
          isVerifiedPlayer: role.teamMember?.isVerifiedPlayer,
        }),
      scopeDeleted: Boolean(
        role.competition?.deletedAt || role.school?.deletedAt || role.partner?.deletedAt,
      ),
    };
    return {
      ...eligible,
      permissions: mergeAssignmentPermissions(defaultsByRole.get(role.role) ?? [], overrides),
      label: ROLE_LABELS[role.role],
      scopeLabel: scopeLabel(role),
    };
  });

  const active = resolveActiveAssignment(assignments, user.activeContextPreference?.userRoleId ?? null);
  if (!active) return null;

  const authenticatedUser: AuthenticatedUserRecord = {
    id: user.id,
    deletedAt: user.deletedAt,
    email: user.email,
    emailVerified: user.emailVerified,
    instagram: user.instagram,
    name: user.name,
    surname: user.surname,
    schoolId: user.schoolId,
    roles: user.roles.map((role) => ({ id: role.id, role: role.role, isPrimary: role.isPrimary })),
    school: user.school,
  };

  return {
    userId: user.id,
    user: authenticatedUser,
    activeAssignment: active,
    assignments,
  };
}

export function principalCan(
  principal: AuthorizationPrincipal,
  permission: PermissionKey,
  resource?: ResourceScope,
): boolean {
  return principal.assignments.some((assignment) => {
    if (!isAssignmentEligible(assignment)) return false;
    if (!permissionSatisfied(assignment.permissions, permission)) return false;
    return assignmentCoversResource(assignment, resource);
  });
}

export async function can(
  userId: string,
  permission: PermissionKey,
  resource?: ResourceScope,
): Promise<boolean> {
  const principal = await resolvePrincipal(userId);
  if (!principal) return false;
  return principalCan(principal, permission, resource);
}

export async function getAuthorizedContexts(userId: string) {
  const principal = await resolvePrincipal(userId);
  if (!principal) return null;
  return {
    activeAssignmentId: principal.activeAssignment.id,
    activeRole: principal.activeAssignment.role,
    contexts: principal.assignments.filter(isAssignmentEligible).map((assignment) => ({
      assignmentId: assignment.id,
      role: assignment.role,
      label: assignment.label,
      scopeLabel: assignment.scopeLabel,
      isActive: assignment.id === principal.activeAssignment.id,
      homePath: contextHomePath(assignment.role),
    })),
  };
}

export function assertCapability(
  principal: AuthorizationPrincipal | null,
  permission: PermissionKey,
  resource?: ResourceScope,
): AuthorizationPrincipal {
  if (!principal) {
    throw new AppError("UNAUTHORIZED", "Autenticazione richiesta.", 401);
  }
  if (!principalCan(principal, permission, resource)) {
    throw new AppError("FORBIDDEN", "Permessi insufficienti.", 403);
  }
  return principal;
}
