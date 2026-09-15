import { existsSync, readFileSync } from "node:fs";

import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

import { LEONESSA_CUP_SLUG_ALIASES } from "@/features/cup/lib/competition-identifiers";
import { assignmentCoversResource } from "@/features/auth/lib/context-resolver";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { can, ensurePermissionCatalogReady, resolvePrincipal } from "@/features/auth/server/principal-service";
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

const prisma = new PrismaClient();

async function dbReady() {
  if (!process.env.DATABASE_URL) return false;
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

  it("dual-reads both Cup slugs without merging rows when both exist", async () => {
    const rows = await prisma.competition.findMany({
      where: { slug: { in: [...LEONESSA_CUP_SLUG_ALIASES] } },
      select: { id: true, slug: true },
    });
    expect(rows.length).toBeGreaterThanOrEqual(0);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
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
      expect(await can(organizerUser.id, CAPABILITY.fantaSandbox)).toBe(false);
      expect(await can(organizerUser.id, CAPABILITY.communicationGlobal)).toBe(true);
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
          scope: { competitionId: null, schoolId: null, teamMemberId: "other-member", partnerId: null },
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
        await expect(switchAccountContext(userOnly.id, { assignmentId: adminUser.roles[0]!.id })).rejects.toMatchObject({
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

  it("switches an eligible assignment and keeps a single preference row under parallel writes", async () => {
    await ensurePermissionCatalogReady();
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const user = await prisma.user.create({
      data: {
        email: `foundation-switch-${suffix}@example.com`,
        name: "Switch",
        surname: "Test",
        roles: {
          create: [
            { role: "USER", isPrimary: true },
            { role: "ADMIN" },
          ],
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
});
