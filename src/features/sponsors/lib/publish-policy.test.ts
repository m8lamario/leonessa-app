import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { ROLE_PERMISSION_GRANTS } from "@/features/auth/lib/permission-catalog";
import { CAPABILITY, INVENTORIED_ROUTE_CAPABILITIES } from "@/features/auth/lib/route-capabilities";

import { SPONSOR_ADMIN_AUDIT_ENTITY_TYPES, SPONSOR_ADMIN_AUDIT_RATE_LIMIT } from "./audit-rate";
import { NAME_ONLY_PUBLISH_MESSAGE, requiresNameOnlyConfirmation } from "./placement-window";
import { SPONSOR_PLACEMENT_SURFACES, SURFACE_LABELS } from "./surfaces";

describe("sponsor presence publication policy", () => {
  it("exposes SHARE_CARD to admin with the card label", () => {
    expect(SPONSOR_PLACEMENT_SURFACES).toContain("SHARE_CARD");
    expect(SURFACE_LABELS.SHARE_CARD).toBe("Card condivisibili");
  });

  it("requires explicit name-only confirmation when the partner has no logo", () => {
    expect(requiresNameOnlyConfirmation(false, undefined)).toBe(true);
    expect(requiresNameOnlyConfirmation(false, false)).toBe(true);
    expect(requiresNameOnlyConfirmation(false, true)).toBe(false);
    expect(requiresNameOnlyConfirmation(true, false)).toBe(false);
    expect(NAME_ONLY_PUBLISH_MESSAGE).toBe(
      "Il partner non ha un logo: conferma la pubblicazione con il solo nome",
    );
  });

  it("maps new admin routes to partner.manage and denies non-ADMIN roles", () => {
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.admin.sponsorPlacements"]).toBe(
      CAPABILITY.partnerManage,
    );
    expect(INVENTORIED_ROUTE_CAPABILITIES["api.admin.partners.logo"]).toBe(
      CAPABILITY.partnerManage,
    );

    for (const role of ["ORGANIZER", "STAFF", "USER"] as const) {
      expect(ROLE_PERMISSION_GRANTS[role].includes(CAPABILITY.partnerManage)).toBe(false);
    }
    expect(ROLE_PERMISSION_GRANTS.ADMIN.includes(CAPABILITY.partnerManage)).toBe(true);
  });

  it("uses a dedicated sponsor admin audit limit above the role assignment cap", () => {
    expect(SPONSOR_ADMIN_AUDIT_RATE_LIMIT).toBe(200);
    expect(SPONSOR_ADMIN_AUDIT_RATE_LIMIT).toBeGreaterThan(30);
    expect([...SPONSOR_ADMIN_AUDIT_ENTITY_TYPES].sort()).toEqual(["Partner", "SponsorPlacement"]);
  });

  it("authorizes partner.manage before loading the resource on new admin id routes", () => {
    const files = [
      "src/app/api/admin/sponsor-placements/[id]/route.ts",
      "src/app/api/admin/sponsor-placements/[id]/publish/route.ts",
      "src/app/api/admin/sponsor-placements/[id]/draft/route.ts",
      "src/app/api/admin/sponsor-placements/[id]/archive/route.ts",
      "src/app/api/admin/partners/[id]/logo/route.ts",
      "src/app/api/admin/partners/[id]/logo/sign/route.ts",
    ];
    for (const file of files) {
      const source = readFileSync(resolve(process.cwd(), file), "utf8");
      const handlers = source.split(/export async function \w+/).slice(1);
      expect(handlers.length, file).toBeGreaterThan(0);
      for (const handler of handlers) {
        const origin = handler.indexOf("assertSameOrigin");
        const capability = handler.indexOf("requireCapability");
        const resourceLoad = ["getPlacementResource", "prisma.partner.findFirst"]
          .map((token) => handler.indexOf(token))
          .filter((index) => index >= 0)
          .sort((a, b) => a - b)[0];
        expect(origin, file).toBeGreaterThan(-1);
        expect(capability, file).toBeGreaterThan(origin);
        expect(resourceLoad, file).toBeGreaterThan(capability);
      }
    }
  });
});
