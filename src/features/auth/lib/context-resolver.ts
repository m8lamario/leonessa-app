import type { ApplicationRole } from "@/types/auth";

export type AssignmentScope = {
  competitionId: string | null;
  schoolId: string | null;
  teamMemberId: string | null;
  partnerId: string | null;
};

export type EligibleAssignment = {
  id: string;
  role: ApplicationRole;
  isPrimary: boolean;
  revokedAt: Date | null;
  scope: AssignmentScope;
  teamMemberActive: boolean;
  scopeDeleted: boolean;
};

export type ResourceScope = {
  competitionId?: string;
  schoolId?: string;
  teamId?: string;
  teamMemberId?: string;
  partnerId?: string;
};

export function isPlayerMembershipActive(input: {
  teamMemberId: string | null;
  leftAt?: Date | null;
  memberRole?: string | null;
  isVerifiedPlayer?: boolean | null;
}): boolean {
  return Boolean(
    input.teamMemberId &&
      input.leftAt == null &&
      input.memberRole === "PLAYER" &&
      input.isVerifiedPlayer === true,
  );
}

export function isAssignmentEligible(assignment: EligibleAssignment): boolean {
  if (assignment.revokedAt) return false;
  if (assignment.scopeDeleted) return false;
  if (assignment.role === "PLAYER" && !assignment.teamMemberActive) return false;
  return true;
}

export function resolveActiveAssignment<T extends EligibleAssignment>(
  assignments: T[],
  preferenceAssignmentId: string | null,
): T | null {
  const eligible = assignments.filter(isAssignmentEligible);
  if (eligible.length === 0) return null;

  if (preferenceAssignmentId) {
    const preferred = eligible.find((assignment) => assignment.id === preferenceAssignmentId);
    if (preferred) return preferred;
  }

  const primary = eligible.find((assignment) => assignment.isPrimary);
  if (primary) {
    if (primary.role === "USER") {
      const player = eligible.find((assignment) => assignment.role === "PLAYER");
      if (player) return player;
    }
    return primary;
  }

  return eligible.find((assignment) => assignment.role === "USER") ?? eligible[0] ?? null;
}

export function isGlobalScope(scope: AssignmentScope): boolean {
  return !scope.competitionId && !scope.schoolId && !scope.teamMemberId && !scope.partnerId;
}

export function assignmentCoversResource(assignment: EligibleAssignment, resource?: ResourceScope): boolean {
  if (!isAssignmentEligible(assignment)) return false;
  if (!resource) return true;
  if (isGlobalScope(assignment.scope)) return true;

  const required: Array<[string | null, string | undefined]> = [
    [assignment.scope.competitionId, resource.competitionId],
    [assignment.scope.schoolId, resource.schoolId],
    [assignment.scope.teamMemberId, resource.teamMemberId],
    [assignment.scope.partnerId, resource.partnerId],
  ];

  for (const [assigned, requested] of required) {
    if (!assigned) continue;
    if (!requested || assigned !== requested) return false;
  }

  return true;
}

export function contextHomePath(role: ApplicationRole): string {
  switch (role) {
    case "PLAYER":
      return "/player-workspace";
    case "SCHOOL_REP":
      return "/representative";
    case "STAFF":
      return "/staff";
    case "ORGANIZER":
    case "ADMIN":
      return "/admin";
    default:
      return "/dashboard";
  }
}
