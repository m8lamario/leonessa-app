import type { ApplicationRole } from "@/types/auth";
import { AppError } from "@/utils/errors";

import {
  assignmentCoversResource,
  isAssignmentEligible,
  isGlobalScope,
  type EligibleAssignment,
  type ResourceScope,
} from "./context-resolver";
import { permissionSatisfied } from "./permission-merge";

export type RoleActor = {
  assignments: Array<EligibleAssignment & { permissions: ReadonlySet<string> }>;
};

export const ADMIN_ASSIGNABLE_ROLES = ["ORGANIZER", "STAFF", "SCHOOL_REP", "ADMIN"] as const;
export const ORGANIZER_ASSIGNABLE_ROLES = ["STAFF", "SCHOOL_REP"] as const;

export type AssignableRole = (typeof ADMIN_ASSIGNABLE_ROLES)[number];

export type RoleAssignmentScopeInput = {
  role: AssignableRole;
  competitionId: string | null;
  schoolId: string | null;
  teamMemberId?: string | null;
  partnerId?: string | null;
};

export function isAssignableRole(value: string): value is AssignableRole {
  return (ADMIN_ASSIGNABLE_ROLES as readonly string[]).includes(value);
}

export function actorHasRoleAssignmentManage(principal: RoleActor): boolean {
  return principal.assignments.some(
    (assignment) =>
      isAssignmentEligible(assignment) &&
      permissionSatisfied(assignment.permissions, "role.assignment.manage"),
  );
}

export function actorScopedAssignmentCompetitions(principal: RoleActor): string[] {
  return [
    ...new Set(
      principal.assignments
        .filter(
          (assignment) =>
            isAssignmentEligible(assignment) &&
            permissionSatisfied(assignment.permissions, "role.assignment.scoped") &&
            assignment.scope.competitionId,
        )
        .map((assignment) => assignment.scope.competitionId as string),
    ),
  ];
}

export function assignableRolesFor(principal: RoleActor): AssignableRole[] {
  if (actorHasRoleAssignmentManage(principal)) {
    return [...ADMIN_ASSIGNABLE_ROLES];
  }
  if (actorScopedAssignmentCompetitions(principal).length > 0) {
    return [...ORGANIZER_ASSIGNABLE_ROLES];
  }
  return [];
}

function coveringScopedAssignment(principal: RoleActor, resource: ResourceScope) {
  return principal.assignments.find(
    (assignment) =>
      isAssignmentEligible(assignment) &&
      permissionSatisfied(assignment.permissions, "role.assignment.scoped") &&
      !isGlobalScope(assignment.scope) &&
      assignmentCoversResource(assignment, resource),
  );
}

export function assertActorMayAssign(
  principal: RoleActor,
  target: RoleAssignmentScopeInput,
  options: { schoolHasTeamInCompetition: boolean },
): void {
  if (target.role === "ADMIN") {
    if (!actorHasRoleAssignmentManage(principal)) {
      throw new AppError("FORBIDDEN", "Solo un amministratore può assegnare ADMIN.", 403);
    }
    if (target.competitionId || target.schoolId || target.teamMemberId || target.partnerId) {
      throw new AppError("BAD_REQUEST", "L'assegnazione ADMIN è globale.", 400);
    }
    return;
  }

  if (target.teamMemberId || target.partnerId) {
    throw new AppError("BAD_REQUEST", "Scope non ammesso per questo ruolo.", 400);
  }

  if (actorHasRoleAssignmentManage(principal)) {
    assertExplicitOperationalScope(target, options);
    return;
  }

  if (!ORGANIZER_ASSIGNABLE_ROLES.includes(target.role as (typeof ORGANIZER_ASSIGNABLE_ROLES)[number])) {
    throw new AppError("FORBIDDEN", "Puoi assegnare solo staff e rappresentanti del tuo torneo.", 403);
  }
  if (!target.competitionId) {
    throw new AppError("FORBIDDEN", "Lo scope globale non è ammesso.", 403);
  }
  const covering = coveringScopedAssignment(principal, {
    competitionId: target.competitionId,
    schoolId: target.schoolId ?? undefined,
  });
  if (!covering) {
    throw new AppError("FORBIDDEN", "Permessi insufficienti per questo torneo.", 403);
  }
  assertExplicitOperationalScope(target, options);
}

export function assertActorMayRevoke(
  principal: RoleActor,
  target: { role: ApplicationRole; competitionId: string | null; schoolId: string | null; teamMemberId?: string | null; partnerId?: string | null },
): void {
  if (!isAssignableRole(target.role)) {
    throw new AppError("FORBIDDEN", "Questo ruolo non si revoca da qui.", 403);
  }
  assertActorMayAssign(
    principal,
    {
      role: target.role,
      competitionId: target.competitionId,
      schoolId: target.schoolId,
      teamMemberId: target.teamMemberId,
      partnerId: target.partnerId,
    },
    { schoolHasTeamInCompetition: true },
  );
}

function assertExplicitOperationalScope(
  target: RoleAssignmentScopeInput,
  options: { schoolHasTeamInCompetition: boolean },
) {
  if (target.role === "ORGANIZER" || target.role === "STAFF") {
    if (!target.competitionId) {
      throw new AppError("BAD_REQUEST", "Serve lo scope del torneo.", 400);
    }
    if (target.schoolId) {
      throw new AppError("BAD_REQUEST", "Staff e organizzatore non usano lo scope scuola.", 400);
    }
    return;
  }
  if (target.role === "SCHOOL_REP") {
    if (!target.schoolId || !target.competitionId) {
      throw new AppError("BAD_REQUEST", "Il rappresentante richiede scuola e torneo.", 400);
    }
    if (!options.schoolHasTeamInCompetition) {
      throw new AppError("BAD_REQUEST", "La scuola non ha una squadra in questo torneo.", 400);
    }
  }
}

export function assertCanRevokeAdmin(activeAdminCount: number) {
  if (activeAdminCount <= 1) {
    throw new AppError("CONFLICT", "Non puoi revocare l'ultimo amministratore.", 409);
  }
}

export function canReviewStaffApplication(principal: RoleActor, resource: ResourceScope): boolean {
  return principal.assignments.some(
    (assignment) =>
      isAssignmentEligible(assignment) &&
      (assignment.role === "ADMIN" || assignment.role === "ORGANIZER") &&
      assignmentCoversResource(assignment, resource),
  );
}
