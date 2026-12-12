import { describe, expect, it } from "vitest";

import {
  ORGANIZER_EXCLUDED_PERMISSIONS,
  ORGANIZER_OPTIONAL_GRANTS,
  PERMISSION_DEFINITIONS,
  ROLE_PERMISSION_GRANTS,
  SCHOOL_REP_EXTRA_PERMISSIONS,
  USER_BASE_PERMISSIONS,
} from "./permission-catalog";
import { mergeAssignmentPermissions, permissionSatisfied } from "./permission-merge";
import {
  isPlayerMembershipActive,
  resolveActiveAssignment,
  type EligibleAssignment,
} from "./context-resolver";

function assignment(
  overrides: Partial<EligibleAssignment> & Pick<EligibleAssignment, "id" | "role">,
): EligibleAssignment {
  return {
    isPrimary: false,
    revokedAt: null,
    scope: { competitionId: null, schoolId: null, teamMemberId: null, partnerId: null },
    teamMemberActive: true,
    scopeDeleted: false,
    ...overrides,
  };
}

describe("permission seed matrix (PERMISSIONS.md §4 / ADR-038)", () => {
  it("seeds USER with required consumer base permissions", () => {
    for (const key of [
      "profile.self.read",
      "account.settings.update",
      "application.self.create",
      "fanta.self.manage",
      "reward.redeem",
    ] as const) {
      expect(ROLE_PERMISSION_GRANTS.USER).toContain(key);
    }
  });

  it("does not seed SCHOOL_REP with team.application.review", () => {
    expect(ROLE_PERMISSION_GRANTS.SCHOOL_REP).not.toContain("team.application.review");
    expect(SCHOOL_REP_EXTRA_PERMISSIONS).not.toContain("team.application.review");
    expect(ROLE_PERMISSION_GRANTS.SCHOOL_REP).toContain("team.roster.manage");
  });

  it("seeds STAFF with official match writes and ORGANIZER with scoped assignment", () => {
    expect(ROLE_PERMISSION_GRANTS.STAFF).toContain("match.event.manage");
    expect(ROLE_PERMISSION_GRANTS.STAFF).toContain("match.official.update");
    expect(ROLE_PERMISSION_GRANTS.ORGANIZER).toContain("match.official.update");
    expect(ROLE_PERMISSION_GRANTS.ORGANIZER).toContain("team.application.review");
    expect(ROLE_PERMISSION_GRANTS.ORGANIZER).toContain("role.assignment.scoped");
    expect(ROLE_PERMISSION_GRANTS.ORGANIZER).not.toContain("role.assignment.manage");
    expect(ROLE_PERMISSION_GRANTS.ADMIN).toContain("role.assignment.scoped");
  });

  it("marks role.assignment.scoped as HIGH risk", () => {
    expect(PERMISSION_DEFINITIONS.find((row) => row.key === "role.assignment.scoped")?.risk).toBe(
      "HIGH",
    );
  });

  it("excludes ORGANIZER from economy mutation, sandbox, roles, and system settings", () => {
    const organizer = new Set(ROLE_PERMISSION_GRANTS.ORGANIZER);
    for (const key of ORGANIZER_EXCLUDED_PERMISSIONS) {
      expect(organizer.has(key)).toBe(false);
    }
    for (const key of ORGANIZER_OPTIONAL_GRANTS) {
      expect(organizer.has(key)).toBe(false);
    }
    expect(organizer.has("communication.global.publish")).toBe(false);
    expect(organizer.has("partner.manage")).toBe(false);
    expect(organizer.has("fanta.self.manage")).toBe(true);
    expect(organizer.has("sponsor.initiative.manage")).toBe(false);
    expect(organizer.has("reward.catalog.manage")).toBe(false);
    expect(organizer.has("reward.redemption.manage")).toBe(false);
  });

  it("gives ADMIN every catalog permission including ORGANIZER exclusions", () => {
    const admin = new Set(ROLE_PERMISSION_GRANTS.ADMIN);
    for (const key of ORGANIZER_EXCLUDED_PERMISSIONS) {
      expect(admin.has(key)).toBe(true);
    }
    expect(admin.has("fanta.scoring.execute")).toBe(true);
  });

  it("does not invent workspace.switch", () => {
    expect(ROLE_PERMISSION_GRANTS.ADMIN.join(" ")).not.toContain("workspace.switch");
  });
});

describe("permission merge", () => {
  it("applies ALLOW and DENY overrides with DENY removing a default", () => {
    const merged = mergeAssignmentPermissions(USER_BASE_PERMISSIONS, [
      { key: "economy.adjust", effect: "ALLOW" },
      { key: "fanta.self.manage", effect: "DENY" },
    ]);
    expect(merged.has("economy.adjust")).toBe(true);
    expect(merged.has("fanta.self.manage")).toBe(false);
    expect(merged.has("fanta.self.read")).toBe(true);
  });

  it("lets .manage imply .read on the same resource", () => {
    const granted = new Set(["fanta.self.manage"]);
    expect(permissionSatisfied(granted, "fanta.self.read")).toBe(true);
    expect(permissionSatisfied(granted, "fanta.sandbox.manage")).toBe(false);
  });
});

describe("active context fallback", () => {
  it("uses preference, then primary, then USER", () => {
    const user = assignment({ id: "user", role: "USER" });
    const admin = assignment({ id: "admin", role: "ADMIN", isPrimary: true });
    const player = assignment({ id: "player", role: "PLAYER" });

    expect(resolveActiveAssignment([user, admin, player], "player")?.id).toBe("player");
    expect(resolveActiveAssignment([user, admin, player], "missing")?.id).toBe("admin");
    expect(resolveActiveAssignment([user, player], null)?.id).toBe("user");
  });

  it("prefers an eligible PLAYER over a primary USER when no preference is saved", () => {
    const user = assignment({ id: "user", role: "USER", isPrimary: true });
    const player = assignment({ id: "player", role: "PLAYER" });
    const stalePlayer = assignment({ id: "stale", role: "PLAYER", teamMemberActive: false });
    const staff = assignment({ id: "staff", role: "STAFF", isPrimary: true });

    expect(resolveActiveAssignment([user, player], null)?.id).toBe("player");
    expect(resolveActiveAssignment([user, stalePlayer], null)?.id).toBe("user");
    expect(resolveActiveAssignment([user, player], "user")?.id).toBe("user");
    expect(resolveActiveAssignment([staff, player], null)?.id).toBe("staff");
  });

  it("requires a verified active TeamMember for PLAYER eligibility", () => {
    expect(
      isPlayerMembershipActive({
        teamMemberId: null,
        leftAt: null,
        memberRole: "PLAYER",
        isVerifiedPlayer: true,
      }),
    ).toBe(false);
    expect(
      isPlayerMembershipActive({
        teamMemberId: "tm-1",
        leftAt: null,
        memberRole: "PLAYER",
        isVerifiedPlayer: false,
      }),
    ).toBe(false);
    expect(
      isPlayerMembershipActive({
        teamMemberId: "tm-1",
        leftAt: null,
        memberRole: "PLAYER",
        isVerifiedPlayer: true,
      }),
    ).toBe(true);
  });

  it("skips revoked and invalid PLAYER membership", () => {
    const user = assignment({ id: "user", role: "USER" });
    const revoked = assignment({
      id: "revoked",
      role: "ADMIN",
      revokedAt: new Date(),
      isPrimary: true,
    });
    const stalePlayer = assignment({ id: "player", role: "PLAYER", teamMemberActive: false });

    expect(resolveActiveAssignment([revoked, stalePlayer, user], "revoked")?.id).toBe("user");
  });
});
