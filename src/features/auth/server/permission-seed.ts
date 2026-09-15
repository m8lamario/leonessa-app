import type { PrismaClient } from "@prisma/client";

import { PERMISSION_DEFINITIONS, ROLE_PERMISSION_GRANTS } from "../lib/permission-catalog";

type SeedClient = Pick<PrismaClient, "permission" | "rolePermission">;

export async function seedPermissionCatalog(db: SeedClient): Promise<void> {
  for (const definition of PERMISSION_DEFINITIONS) {
    await db.permission.upsert({
      where: { key: definition.key },
      update: {
        description: definition.description,
        risk: definition.risk,
        active: true,
      },
      create: {
        key: definition.key,
        description: definition.description,
        risk: definition.risk,
        active: true,
      },
    });
  }

  const permissions = await db.permission.findMany({
    select: { id: true, key: true },
  });
  const idByKey = new Map(permissions.map((permission) => [permission.key, permission.id]));

  for (const [role, keys] of Object.entries(ROLE_PERMISSION_GRANTS)) {
    const desiredIds = new Set(
      keys.map((key) => {
        const id = idByKey.get(key);
        if (!id) {
          throw new Error(`Missing permission row for ${key}`);
        }
        return id;
      }),
    );

    const existing = await db.rolePermission.findMany({
      where: { role: role as keyof typeof ROLE_PERMISSION_GRANTS },
      select: { id: true, permissionId: true },
    });

    const extra = existing.filter((row) => !desiredIds.has(row.permissionId));
    if (extra.length > 0) {
      await db.rolePermission.deleteMany({
        where: { id: { in: extra.map((row) => row.id) } },
      });
    }

    const existingIds = new Set(existing.map((row) => row.permissionId));
    for (const permissionId of desiredIds) {
      if (existingIds.has(permissionId)) continue;
      await db.rolePermission.create({
        data: {
          role: role as keyof typeof ROLE_PERMISSION_GRANTS,
          permissionId,
        },
      });
    }
  }
}
