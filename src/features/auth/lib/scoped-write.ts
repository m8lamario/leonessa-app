import type { PermissionKey } from "./permission-catalog";
import { permissionSatisfied } from "./permission-merge";
import {
  assignmentCoversResource,
  isAssignmentEligible,
  isGlobalScope,
  type EligibleAssignment,
  type ResourceScope,
} from "./context-resolver";

export const SCOPED_WRITE_PERMISSIONS = [
  "match.official.update",
  "match.event.manage",
  "team.roster.manage",
  "team.application.review",
  "role.assignment.scoped",
] as const satisfies readonly PermissionKey[];

export type ScopedWritePermission = (typeof SCOPED_WRITE_PERMISSIONS)[number];

export function isScopedWritePermission(key: PermissionKey): key is ScopedWritePermission {
  return (SCOPED_WRITE_PERMISSIONS as readonly string[]).includes(key);
}

export function coveringAssignmentAllowsScopedWrite<T extends EligibleAssignment & { permissions: ReadonlySet<string> }>(
  assignments: readonly T[],
  permission: PermissionKey,
  resource: ResourceScope,
): boolean {
  const covering = assignments.filter((assignment) => {
    if (!isAssignmentEligible(assignment)) return false;
    if (!permissionSatisfied(assignment.permissions, permission)) return false;
    return assignmentCoversResource(assignment, resource);
  });
  if (covering.length === 0) return false;
  if (!isScopedWritePermission(permission)) return true;
  return covering.some((assignment) => assignment.role === "ADMIN" || !isGlobalScope(assignment.scope));
}
