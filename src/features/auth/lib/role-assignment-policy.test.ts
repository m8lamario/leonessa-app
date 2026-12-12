import { describe, expect, it } from "vitest";

import { AppError } from "@/utils/errors";

import type { EligibleAssignment } from "./context-resolver";
import {
  assertActorMayAssign,
  assertCanRevokeAdmin,
  assignableRolesFor,
  canReviewStaffApplication,
  type RoleActor,
} from "./role-assignment-policy";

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

function principal(
  assignments: Array<EligibleAssignment & { permissions: ReadonlySet<string> }>,
): RoleActor {
  return { assignments };
}

const cup = "cup-1";
const otherCup = "cup-2";
const school = "school-1";

describe("role assignment policy", () => {
  it("lets an organizer assign STAFF in their tournament and rejects another tournament, ADMIN, ORGANIZER, PLAYER", () => {
    const organizer = principal([
      assignment({
        id: "org",
        role: "ORGANIZER",
        permissions: new Set(["role.assignment.scoped"]),
        scope: { competitionId: cup, schoolId: null, teamMemberId: null, partnerId: null },
      }),
    ]);

    expect(assignableRolesFor(organizer)).toEqual(["STAFF", "SCHOOL_REP"]);
    expect(() =>
      assertActorMayAssign(
        organizer,
        { role: "STAFF", competitionId: cup, schoolId: null },
        { schoolHasTeamInCompetition: true },
      ),
    ).not.toThrow();
    expect(() =>
      assertActorMayAssign(
        organizer,
        { role: "STAFF", competitionId: otherCup, schoolId: null },
        { schoolHasTeamInCompetition: true },
      ),
    ).toThrow(AppError);
    expect(() =>
      assertActorMayAssign(
        organizer,
        { role: "ADMIN", competitionId: null, schoolId: null },
        { schoolHasTeamInCompetition: true },
      ),
    ).toThrow(AppError);
    expect(() =>
      assertActorMayAssign(
        organizer,
        { role: "ORGANIZER", competitionId: cup, schoolId: null },
        { schoolHasTeamInCompetition: true },
      ),
    ).toThrow(AppError);
    expect(() =>
      assertActorMayAssign(
        organizer,
        { role: "STAFF", competitionId: null, schoolId: null },
        { schoolHasTeamInCompetition: true },
      ),
    ).toThrow(AppError);
  });

  it("lets admin assign ORGANIZER/STAFF/SCHOOL_REP with explicit scope and ADMIN globally", () => {
    const admin = principal([
      assignment({
        id: "admin",
        role: "ADMIN",
        permissions: new Set(["role.assignment.manage", "role.assignment.scoped"]),
      }),
    ]);
    expect(assignableRolesFor(admin)).toEqual(["ORGANIZER", "STAFF", "SCHOOL_REP", "ADMIN"]);
    expect(() =>
      assertActorMayAssign(
        admin,
        { role: "ORGANIZER", competitionId: cup, schoolId: null },
        { schoolHasTeamInCompetition: true },
      ),
    ).not.toThrow();
    expect(() =>
      assertActorMayAssign(
        admin,
        { role: "SCHOOL_REP", competitionId: cup, schoolId: school },
        { schoolHasTeamInCompetition: true },
      ),
    ).not.toThrow();
    expect(() =>
      assertActorMayAssign(
        admin,
        { role: "ADMIN", competitionId: null, schoolId: null },
        { schoolHasTeamInCompetition: true },
      ),
    ).not.toThrow();
    expect(() =>
      assertActorMayAssign(
        admin,
        { role: "STAFF", competitionId: null, schoolId: null },
        { schoolHasTeamInCompetition: true },
      ),
    ).toThrow(AppError);
  });

  it("forbids a school representative from reviewing STAFF applications", () => {
    const representative = principal([
      assignment({
        id: "rep",
        role: "SCHOOL_REP",
        permissions: new Set(["team.roster.manage", "school.dashboard.read"]),
        scope: { competitionId: cup, schoolId: school, teamMemberId: null, partnerId: null },
      }),
    ]);
    expect(
      canReviewStaffApplication(representative, { competitionId: cup, schoolId: school }),
    ).toBe(false);
    const organizer = principal([
      assignment({
        id: "org",
        role: "ORGANIZER",
        permissions: new Set(["team.application.review"]),
        scope: { competitionId: cup, schoolId: null, teamMemberId: null, partnerId: null },
      }),
    ]);
    expect(canReviewStaffApplication(organizer, { competitionId: cup, schoolId: school })).toBe(true);
  });

  it("refuses to revoke the last admin", () => {
    expect(() => assertCanRevokeAdmin(1)).toThrow(AppError);
    expect(() => assertCanRevokeAdmin(2)).not.toThrow();
  });
});
