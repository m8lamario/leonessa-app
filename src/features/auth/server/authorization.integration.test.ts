import { existsSync, readFileSync } from "node:fs";

import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import {
  LEONESSA_CUP_KNOWN_SLUGS,
  editionForLeonessaCupSlug,
  slugForLeonessaCupEdition,
} from "@/features/cup/lib/competition-identifiers";
import { assignmentCoversResource } from "@/features/auth/lib/context-resolver";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import {
  can,
  ensurePermissionCatalogReady,
  resolvePrincipal,
} from "@/features/auth/server/principal-service";
import { switchAccountContext } from "@/features/auth/server/context-service";
import { seedPermissionCatalog } from "@/features/auth/server/permission-seed";
import { ROLE_PERMISSION_GRANTS } from "@/features/auth/lib/permission-catalog";

function loadEnvFiles() {
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}

loadEnvFiles();

function isAllowedIsolationDatabaseUrl(databaseUrl: string | undefined): boolean {
  if (!databaseUrl) return false;
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    if (host !== "localhost" && host !== "127.0.0.1") return false;
    const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, "").split("/")[0] ?? "");
    return Boolean(process.env.CI) || dbName.toLowerCase().includes("test");
  } catch {
    return false;
  }
}

const prisma = new PrismaClient();

async function dbReady() {
  if (!isAllowedIsolationDatabaseUrl(process.env.DATABASE_URL)) return false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

const ready = await dbReady();

describe.skipIf(!ready)("authorization foundation (postgres)", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("seeds the permission catalog idempotently", async () => {
    await seedPermissionCatalog(prisma);
    await seedPermissionCatalog(prisma);
    const permissions = await prisma.permission.count();
    const rolePerms = await prisma.rolePermission.count();
    expect(permissions).toBeGreaterThan(70);
    expect(rolePerms).toBe(
      Object.values(ROLE_PERMISSION_GRANTS).reduce((sum, keys) => sum + keys.length, 0),
    );
  });

  it("resolves each Cup edition slug to its own row and never the other", async () => {
    const runtimeSlug = slugForLeonessaCupEdition("runtime");
    const seedSlug = slugForLeonessaCupEdition("seed");
    await prisma.competition.upsert({
      where: { slug: runtimeSlug },
      update: { deletedAt: null },
      create: {
        name: "Leonessa Cup",
        slug: runtimeSlug,
        season: "2026",
        status: "UPCOMING",
        startDate: new Date("2026-09-01T00:00:00.000Z"),
        endDate: new Date("2027-06-30T00:00:00.000Z"),
      },
    });
    await prisma.competition.upsert({
      where: { slug: seedSlug },
      update: { deletedAt: null },
      create: {
        name: "Leonessa Cup 2026",
        slug: seedSlug,
        season: "2026",
        status: "UPCOMING",
        startDate: new Date("2026-09-01T00:00:00.000Z"),
        endDate: new Date("2027-06-30T00:00:00.000Z"),
      },
    });

    const rows = await prisma.competition.findMany({
      where: { slug: { in: [...LEONESSA_CUP_KNOWN_SLUGS] } },
      select: { id: true, slug: true },
    });
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((row) => row.id)).size).toBe(2);

    const runtimeRow = rows.find((row) => row.slug === runtimeSlug);
    const seedRow = rows.find((row) => row.slug === seedSlug);
    expect(runtimeRow).toBeTruthy();
    expect(seedRow).toBeTruthy();
    expect(runtimeRow!.id).not.toBe(seedRow!.id);
    expect(editionForLeonessaCupSlug(runtimeRow!.slug)).toBe("runtime");
    expect(editionForLeonessaCupSlug(seedRow!.slug)).toBe("seed");

    const byRuntime = await prisma.competition.findUnique({
      where: { slug: runtimeSlug },
      select: { id: true, slug: true },
    });
    const bySeed = await prisma.competition.findUnique({
      where: { slug: seedSlug },
      select: { id: true, slug: true },
    });
    expect(byRuntime?.id).toBe(runtimeRow!.id);
    expect(bySeed?.id).toBe(seedRow!.id);
    expect(byRuntime?.id).not.toBe(bySeed?.id);
  });

  it("authorizes ADMIN, denies ORGANIZER sandbox, and rejects revoked or wrong-scope assignments", async () => {
    await ensurePermissionCatalogReady();
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const adminUser = await prisma.user.create({
      data: {
        email: `foundation-admin-${suffix}@example.com`,
        name: "Admin",
        surname: "Test",
        roles: { create: { role: "ADMIN", isPrimary: true } },
      },
      include: { roles: true },
    });
    const organizerUser = await prisma.user.create({
      data: {
        email: `foundation-org-${suffix}@example.com`,
        name: "Org",
        surname: "Test",
        roles: { create: { role: "ORGANIZER", isPrimary: true } },
      },
    });
    const playerUser = await prisma.user.create({
      data: {
        email: `foundation-player-${suffix}@example.com`,
        name: "Player",
        surname: "Test",
        roles: { create: [{ role: "USER", isPrimary: true }, { role: "PLAYER" }] },
      },
      include: { roles: true },
    });

    try {
      expect(await can(adminUser.id, CAPABILITY.fantaSandbox)).toBe(true);
      expect(await can(adminUser.id, CAPABILITY.partnerManage)).toBe(true);
      expect(await can(adminUser.id, CAPABILITY.communicationGlobal)).toBe(true);
      expect(await can(organizerUser.id, CAPABILITY.fantaSandbox)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.communicationGlobal)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.partnerManage)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.economyAdjust)).toBe(false);

      const playerRole = playerUser.roles.find((role) => role.role === "PLAYER");
      expect(playerRole).toBeTruthy();
      await prisma.userRole.update({
        where: { id: playerRole!.id },
        data: { teamMemberId: null },
      });
      const denied = assignmentCoversResource(
        {
          id: playerRole!.id,
          role: "PLAYER",
          isPrimary: false,
          revokedAt: null,
          scope: {
            competitionId: null,
            schoolId: null,
            teamMemberId: "other-member",
            partnerId: null,
          },
          teamMemberActive: true,
          scopeDeleted: false,
        },
        { teamMemberId: "this-member" },
      );
      expect(denied).toBe(false);

      await prisma.userRole.update({
        where: { id: adminUser.roles[0]!.id },
        data: { revokedAt: new Date() },
      });
      expect(await can(adminUser.id, CAPABILITY.fantaSandbox)).toBe(false);

      const userOnly = await prisma.user.create({
        data: {
          email: `foundation-user-${suffix}@example.com`,
          name: "User",
          surname: "Test",
          roles: { create: { role: "USER", isPrimary: true } },
        },
      });
      try {
        await expect(
          switchAccountContext(userOnly.id, { assignmentId: adminUser.roles[0]!.id }),
        ).rejects.toMatchObject({
          code: "FORBIDDEN",
        });
      } finally {
        await prisma.user.delete({ where: { id: userOnly.id } });
      }
    } finally {
      await prisma.user.deleteMany({
        where: { id: { in: [adminUser.id, organizerUser.id, playerUser.id] } },
      });
    }
  });

  it("applies DENY overrides, competition scope, ORGANIZER grants, and revocation", async () => {
    await ensurePermissionCatalogReady();
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const economyAdjust = await prisma.permission.findUniqueOrThrow({
      where: { key: "economy.adjust" },
      select: { id: true },
    });
    const competitionA = await prisma.competition.create({
      data: {
        name: `Authz A ${suffix}`,
        slug: `authz-a-${suffix}`,
        season: "2026",
        status: "UPCOMING",
        startDate: new Date("2026-09-01T00:00:00.000Z"),
        endDate: new Date("2027-06-30T00:00:00.000Z"),
      },
    });
    const competitionB = await prisma.competition.create({
      data: {
        name: `Authz B ${suffix}`,
        slug: `authz-b-${suffix}`,
        season: "2026",
        status: "UPCOMING",
        startDate: new Date("2026-09-01T00:00:00.000Z"),
        endDate: new Date("2027-06-30T00:00:00.000Z"),
      },
    });
    const denyUser = await prisma.user.create({
      data: {
        email: `foundation-deny-${suffix}@example.com`,
        name: "Deny",
        surname: "Test",
        roles: { create: { role: "ADMIN", isPrimary: true } },
      },
      include: { roles: true },
    });
    const staffUser = await prisma.user.create({
      data: {
        email: `foundation-staff-${suffix}@example.com`,
        name: "Staff",
        surname: "Test",
        roles: {
          create: { role: "STAFF", isPrimary: true, competitionId: competitionA.id },
        },
      },
    });
    const organizerUser = await prisma.user.create({
      data: {
        email: `foundation-org-grants-${suffix}@example.com`,
        name: "Org",
        surname: "Grants",
        roles: { create: { role: "ORGANIZER", isPrimary: true } },
      },
    });
    const revokedUser = await prisma.user.create({
      data: {
        email: `foundation-revoked-${suffix}@example.com`,
        name: "Revoked",
        surname: "Test",
        roles: { create: { role: "ADMIN", isPrimary: true } },
      },
      include: { roles: true },
    });

    try {
      await prisma.userRolePermission.create({
        data: {
          userRoleId: denyUser.roles[0]!.id,
          permissionId: economyAdjust.id,
          effect: "DENY",
        },
      });
      expect(await can(denyUser.id, CAPABILITY.economyAdjust)).toBe(false);
      expect(await can(denyUser.id, CAPABILITY.fantaSandbox)).toBe(true);

      expect(
        await can(staffUser.id, "staff.shift.self.read", { competitionId: competitionA.id }),
      ).toBe(true);
      expect(
        await can(staffUser.id, "staff.shift.self.read", { competitionId: competitionB.id }),
      ).toBe(false);

      expect(await can(organizerUser.id, CAPABILITY.economyAdjust)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.economySource)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.economyLevel)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.economyFantaReward)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.fantaSandbox)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.fantaScoring)).toBe(false);
      expect(await can(organizerUser.id, "role.assignment.manage")).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.sponsorInitiative)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.partnerManage)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.communicationGlobal)).toBe(false);

      await prisma.userRole.update({
        where: { id: revokedUser.roles[0]!.id },
        data: { revokedAt: new Date() },
      });
      expect(await can(revokedUser.id, CAPABILITY.fantaSandbox)).toBe(false);
    } finally {
      await prisma.user.deleteMany({
        where: {
          id: { in: [denyUser.id, staffUser.id, organizerUser.id, revokedUser.id] },
        },
      });
      await prisma.competition.deleteMany({
        where: { id: { in: [competitionA.id, competitionB.id] } },
      });
    }
  });

  it("switches an eligible assignment and keeps a single preference row under parallel writes", async () => {
    await ensurePermissionCatalogReady();
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const user = await prisma.user.create({
      data: {
        email: `foundation-switch-${suffix}@example.com`,
        name: "Switch",
        surname: "Test",
        roles: {
          create: [{ role: "USER", isPrimary: true }, { role: "ADMIN" }],
        },
      },
      include: { roles: true },
    });
    try {
      const adminRole = user.roles.find((role) => role.role === "ADMIN")!;
      const userRole = user.roles.find((role) => role.role === "USER")!;
      await Promise.all([
        switchAccountContext(user.id, { assignmentId: adminRole.id }),
        switchAccountContext(user.id, { assignmentId: userRole.id }),
      ]);
      const prefs = await prisma.activeContextPreference.findMany({ where: { userId: user.id } });
      expect(prefs).toHaveLength(1);
      const principal = await resolvePrincipal(user.id);
      expect(principal?.activeAssignment.id).toBe(prefs[0]!.userRoleId);
    } finally {
      await prisma.activeContextPreference.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it("removes a leftover ORGANIZER partner.manage RolePermission on catalog seed", async () => {
    await seedPermissionCatalog(prisma);
    const partnerManage = await prisma.permission.findUniqueOrThrow({
      where: { key: "partner.manage" },
      select: { id: true },
    });
    const leftover = await prisma.rolePermission.create({
      data: { role: "ORGANIZER", permissionId: partnerManage.id },
    });

    try {
      await seedPermissionCatalog(prisma);
      expect(await prisma.rolePermission.findUnique({ where: { id: leftover.id } })).toBeNull();
      expect(
        await prisma.rolePermission.findUnique({
          where: { role_permissionId: { role: "ORGANIZER", permissionId: partnerManage.id } },
        }),
      ).toBeNull();
      expect(
        await prisma.rolePermission.findUnique({
          where: { role_permissionId: { role: "ADMIN", permissionId: partnerManage.id } },
        }),
      ).not.toBeNull();
    } finally {
      await prisma.rolePermission.deleteMany({ where: { id: leftover.id } });
    }
  });
});
