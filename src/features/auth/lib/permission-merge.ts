import type { PermissionKey } from "./permission-catalog";

export type PermissionEffect = "ALLOW" | "DENY";

export type PermissionOverride = {
  key: PermissionKey;
  effect: PermissionEffect;
};

export function mergeAssignmentPermissions(
  roleDefaults: readonly PermissionKey[],
  overrides: readonly PermissionOverride[] = [],
): Set<PermissionKey> {
  const granted = new Set<PermissionKey>(roleDefaults);

  for (const override of overrides) {
    if (override.effect === "DENY") {
      granted.delete(override.key);
    } else {
      granted.add(override.key);
    }
  }

  return granted;
}

/** `.manage` includes `.read` on the same resource. */
export function permissionSatisfied(granted: ReadonlySet<string>, needed: string): boolean {
  if (granted.has(needed)) return true;
  if (needed.endsWith(".read")) {
    const manageKey = `${needed.slice(0, -".read".length)}.manage`;
    if (granted.has(manageKey)) return true;
  }
  return false;
}
