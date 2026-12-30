import { describe, expect, it } from "vitest";

import { ROLE_PERMISSION_GRANTS } from "./permission-catalog";
import { CAPABILITY, INVENTORIED_ROUTE_CAPABILITIES } from "./route-capabilities";

describe("inventoried route capabilities", () => {
  it("maps Sandbox and Economy mutation routes to ADMIN-only defaults", () => {
    const organizer = new Set(ROLE_PERMISSION_GRANTS.ORGANIZER);
    const admin = new Set(ROLE_PERMISSION_GRANTS.ADMIN);

    expect(INVENTORIED_ROUTE_CAPABILITIES["api.admin.fanta"]).toBe(CAPABILITY.fantaSandbox);
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.dev.sandbox"]).toBe(CAPABILITY.fantaSandbox);
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.admin.economy.adjust"]).toBe(CAPABILITY.economyAdjust);
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.internal.fanta.scoring"]).toBe(CAPABILITY.fantaScoring);

    expect(organizer.has(CAPABILITY.fantaSandbox)).toBe(false);
    expect(organizer.has(CAPABILITY.economyAdjust)).toBe(false);
    expect(organizer.has(CAPABILITY.economySource)).toBe(false);
    expect(organizer.has(CAPABILITY.fantaScoring)).toBe(false);
    expect(organizer.has(CAPABILITY.communicationGlobal)).toBe(false);
    expect(organizer.has(CAPABILITY.partnerManage)).toBe(false);
    expect(organizer.has(CAPABILITY.contentPublish)).toBe(false);
    expect(INVENTORIED_ROUTE_CAPABILITIES["page.admin.gol"]).toBe(CAPABILITY.contentPublish);
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.admin.goals"]).toBe(CAPABILITY.contentPublish);
    expect(INVENTORIED_ROUTE_CAPABILITIES["page.admin.ruoli"]).toBe(CAPABILITY.roleAssignmentScoped);
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.admin.roles"]).toBe(CAPABILITY.roleAssignmentScoped);
    expect(INVENTORIED_ROUTE_CAPABILITIES["page.admin.verifiche"]).toBe(
      CAPABILITY.teamApplicationReview,
    );
    expect(organizer.has(CAPABILITY.roleAssignmentScoped)).toBe(true);
    expect(organizer.has(CAPABILITY.roleAssignmentManage)).toBe(false);
    expect(organizer.has(CAPABILITY.teamApplicationReview)).toBe(true);
    expect(INVENTORIED_ROUTE_CAPABILITIES["page.staff"]).toBe(CAPABILITY.matchOfficialUpdate);
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.staff"]).toBe(CAPABILITY.matchOfficialUpdate);
    expect(INVENTORIED_ROUTE_CAPABILITIES["page.representative"]).toBe(CAPABILITY.teamRosterManage);
    expect(INVENTORIED_ROUTE_CAPABILITIES["page.playerWorkspace"]).toBe(CAPABILITY.playerSelfRead);
    expect(organizer.has(CAPABILITY.matchOfficialUpdate)).toBe(true);

    expect(admin.has(CAPABILITY.fantaSandbox)).toBe(true);
    expect(admin.has(CAPABILITY.contentPublish)).toBe(true);
    expect(admin.has(CAPABILITY.economyAdjust)).toBe(true);
    expect(admin.has(CAPABILITY.fantaScoring)).toBe(true);
    expect(admin.has(CAPABILITY.communicationGlobal)).toBe(true);
    expect(admin.has(CAPABILITY.partnerManage)).toBe(true);
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.admin.sponsorPlacements"]).toBe(
      CAPABILITY.partnerManage,
    );
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.admin.partners.logo"]).toBe(CAPABILITY.partnerManage);
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.admin.lcsSync"]).toBe(CAPABILITY.systemSettings);
    expect(organizer.has(CAPABILITY.systemSettings)).toBe(false);
    expect(admin.has(CAPABILITY.systemSettings)).toBe(true);
    expect(organizer.has(CAPABILITY.partnerManage)).toBe(false);
    expect(new Set(ROLE_PERMISSION_GRANTS.STAFF).has(CAPABILITY.partnerManage)).toBe(false);
    expect(new Set(ROLE_PERMISSION_GRANTS.USER).has(CAPABILITY.partnerManage)).toBe(false);
  });
});
