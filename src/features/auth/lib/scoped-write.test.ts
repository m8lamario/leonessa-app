import { describe, expect, it } from "vitest";

import type { EligibleAssignment } from "./context-resolver";
import { coveringAssignmentAllowsScopedWrite, isScopedWritePermission } from "./scoped-write";

function assignment(
  overrides: Partial<EligibleAssignment> &
    Pick<EligibleAssignment, "id" | "role"> & { permissions: ReadonlySet<string> },
): EligibleAssignment & { permissions: ReadonlySet<string> } {
  return {
    isPrimary: false,
    revokedAt: null,
    scope: { competitionId: null, schoolId: null, teamMemberId: null, partnerId: null },
    teamMemberActive: true,
    scopeDeleted: false,
    ...overrides,
  };
}

describe("scoped write helper", () => {
  it("lists the write capabilities that reject a global non-admin assignment", () => {
    expect(isScopedWritePermission("team.application.review")).toBe(true);
    expect(isScopedWritePermission("role.assignment.scoped")).toBe(true);
    expect(isScopedWritePermission("match.official.update")).toBe(true);
    expect(isScopedWritePermission("profile.self.read")).toBe(false);
  });

  it("allows ADMIN global scope and rejects a global ORGANIZER on write capabilities", () => {
    const resource = { competitionId: "cup-1" };
    const admin = assignment({
      id: "admin",
      role: "ADMIN",
      permissions: new Set(["team.application.review", "role.assignment.scoped"]),
    });
    const globalOrganizer = assignment({
      id: "org-global",
      role: "ORGANIZER",
      permissions: new Set(["team.application.review", "role.assignment.scoped"]),
    });
    const scopedOrganizer = assignment({
      id: "org-scoped",
      role: "ORGANIZER",
      permissions: new Set(["team.application.review", "role.assignment.scoped"]),
      scope: { competitionId: "cup-1", schoolId: null, teamMemberId: null, partnerId: null },
    });

    expect(coveringAssignmentAllowsScopedWrite([admin], "team.application.review", resource)).toBe(
      true,
    );
    expect(
      coveringAssignmentAllowsScopedWrite([globalOrganizer], "team.application.review", resource),
    ).toBe(false);
    expect(
      coveringAssignmentAllowsScopedWrite([scopedOrganizer], "role.assignment.scoped", resource),
    ).toBe(true);
    expect(
      coveringAssignmentAllowsScopedWrite([scopedOrganizer], "team.application.review", {
        competitionId: "other",
      }),
    ).toBe(false);
  });

  it("allows STAFF with competition scope and rejects the same staff on another tournament", () => {
    const staff = assignment({
      id: "staff",
      role: "STAFF",
      permissions: new Set(["match.event.manage", "match.official.update"]),
      scope: { competitionId: "cup-1", schoolId: null, teamMemberId: null, partnerId: null },
    });
    expect(
      coveringAssignmentAllowsScopedWrite([staff], "match.event.manage", { competitionId: "cup-1" }),
    ).toBe(true);
    expect(
      coveringAssignmentAllowsScopedWrite([staff], "match.official.update", {
        competitionId: "cup-2",
      }),
    ).toBe(false);
  });
});
