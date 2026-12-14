import { describe, expect, it } from "vitest";

import { ROLE_PERMISSION_GRANTS } from "@/features/auth/lib/permission-catalog";
import { mergeAssignmentPermissions } from "@/features/auth/lib/permission-merge";

import {
  consumerNavigationItems,
  controlCenterSectionLinks,
  filterNavByPermissions,
  firstControlCenterHref,
  resolveTaskBarItems,
  shouldHideConsumerNavOnPath,
  taskBarKindForRole,
} from "./workspace-nav.config";

describe("workspace navigation", () => {
  it("uses consumer bar only for USER and none for Control Center roles", () => {
    expect(taskBarKindForRole("USER")).toBe("consumer");
    expect(taskBarKindForRole("PLAYER")).toBe("workspace");
    expect(taskBarKindForRole("SCHOOL_REP")).toBe("workspace");
    expect(taskBarKindForRole("STAFF")).toBe("workspace");
    expect(taskBarKindForRole("ADMIN")).toBe("none");
    expect(taskBarKindForRole("ORGANIZER")).toBe("none");
  });

  it("returns exactly one task bar configuration", () => {
    const userBar = resolveTaskBarItems("USER", new Set());
    const adminBar = resolveTaskBarItems("ADMIN", new Set(ROLE_PERMISSION_GRANTS.ADMIN));
    const playerBar = resolveTaskBarItems(
      "PLAYER",
      mergeAssignmentPermissions(ROLE_PERMISSION_GRANTS.PLAYER),
    );
    expect(userBar).toEqual(consumerNavigationItems);
    expect(adminBar).toBeNull();
    expect(playerBar).toHaveLength(1);
  });

  it("exposes serializable icon keys instead of Lucide components", () => {
    const userBar = resolveTaskBarItems("USER", new Set());
    const playerBar = resolveTaskBarItems(
      "PLAYER",
      mergeAssignmentPermissions(ROLE_PERMISSION_GRANTS.PLAYER),
    );
    const representativeBar = resolveTaskBarItems(
      "SCHOOL_REP",
      mergeAssignmentPermissions(ROLE_PERMISSION_GRANTS.SCHOOL_REP),
    );
    const staffBar = resolveTaskBarItems(
      "STAFF",
      mergeAssignmentPermissions(ROLE_PERMISSION_GRANTS.STAFF),
    );

    for (const item of consumerNavigationItems) {
      expect(typeof item.icon).toBe("string");
      expect(typeof item.icon).not.toBe("function");
    }

    for (const items of [userBar, playerBar, representativeBar, staffBar]) {
      expect(items).not.toBeNull();
      for (const item of items ?? []) {
        expect(typeof item.icon).toBe("string");
        expect(typeof item.icon).not.toBe("function");
      }
    }
  });

  it("hides consumer nav on Fanta team builder", () => {
    expect(shouldHideConsumerNavOnPath("/fanta/team")).toBe(true);
    expect(shouldHideConsumerNavOnPath("/fanta/team/edit")).toBe(true);
    expect(shouldHideConsumerNavOnPath("/fanta")).toBe(false);
  });

  it("filters workspace items by permission", () => {
    const filtered = filterNavByPermissions(
      [
        { id: "a", label: "A", href: "/a" as never, icon: consumerNavigationItems[0]!.icon },
        {
          id: "b",
          label: "B",
          href: "/b" as never,
          icon: consumerNavigationItems[0]!.icon,
          permission: "fanta.sandbox.manage",
        },
      ],
      new Set(["fanta.self.read"]),
    );
    expect(filtered.map((item) => item.id)).toEqual(["a"]);
  });

  it("points Control Center to the first permitted admin surface", () => {
    expect(firstControlCenterHref(new Set(["economy.overview.read"]))).toBe("/admin/economy");
    expect(firstControlCenterHref(new Set(["sponsor.initiative.manage"]))).toBe("/admin/leghe");
    expect(firstControlCenterHref(new Set(["partner.manage"]))).toBeNull();
    expect(firstControlCenterHref(new Set(["fanta.self.read"]))).toBeNull();
  });

  it("lands an ORGANIZER on /admin instead of /admin/leghe", () => {
    const organizer = new Set(ROLE_PERMISSION_GRANTS.ORGANIZER);
    expect(organizer.has("partner.manage")).toBe(false);
    expect(organizer.has("communication.global.publish")).toBe(false);
    expect(organizer.has("sponsor.initiative.manage")).toBe(false);
    expect(organizer.has("competition.manage")).toBe(true);
    expect(firstControlCenterHref(organizer)).toBe("/admin");
    expect(controlCenterSectionLinks(organizer).map((link) => link.href)).toEqual([
      "/admin/ruoli",
      "/admin/verifiche",
      "/staff",
    ]);
  });

  it("exposes the fan extra panel only with content.publish", () => {
    const fan = controlCenterSectionLinks(new Set(["content.publish"]));
    expect(fan).toEqual([
      {
        href: "/admin/fan",
        label: "Fan extra",
        description: "Candidati della settimana e MVP.",
      },
      {
        href: "/admin/gol",
        label: "Gol della settimana",
        description: "Clip, approvazione e votazione.",
      },
    ]);
    expect(controlCenterSectionLinks(new Set(["content.draft.manage"]))).toEqual([]);
  });
});
