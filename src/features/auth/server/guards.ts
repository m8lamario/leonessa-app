import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import type { PermissionKey } from "@/features/auth/lib/permission-catalog";
import { coveringAssignmentAllowsScopedWrite } from "@/features/auth/lib/scoped-write";
import {
  assertCapability,
  principalCan,
  resolvePrincipal,
  type AuthorizationPrincipal,
  type ResourceScope,
} from "@/features/auth/server/principal-service";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { ApplicationRole } from "@/types/auth";
import { AppError } from "@/utils/errors";

export async function getAuthSession() {
  return getServerSession(authOptions);
}

export async function requireSession() {
  const session = await getAuthSession();

  if (!session?.user?.id) {
    throw new AppError("UNAUTHORIZED", "Autenticazione richiesta.", 401);
  }

  return session;
}

export async function requireUser() {
  const session = await requireSession();
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      deletedAt: true,
      email: true,
      emailVerified: true,
      instagram: true,
      name: true,
      surname: true,
      schoolId: true,
      roles: {
        where: { revokedAt: null },
        select: { id: true, role: true, isPrimary: true },
      },
      school: {
        select: { id: true, name: true, shortName: true, logoUrl: true },
      },
    },
  });

  if (!user || user.deletedAt) {
    throw new AppError("UNAUTHORIZED", "Utente non disponibile.", 401);
  }

  return user;
}

/** Same as requireUser, but sends unauthenticated visitors to login instead of throwing. */
export async function requireUserForPage() {
  try {
    return await requireUser();
  } catch (error) {
    if (error instanceof AppError && error.code === "UNAUTHORIZED") {
      redirect("/login");
    }

    throw error;
  }
}

export async function requireRole(role: ApplicationRole) {
  const user = await requireUser();
  const hasRole = user.roles.some((userRole) => userRole.role === role);

  if (!hasRole) {
    throw new AppError("FORBIDDEN", "Permessi insufficienti.", 403);
  }

  return user;
}

export async function requireAnyRole(roles: ApplicationRole[]) {
  const user = await requireUser();
  const hasRole = user.roles.some((userRole) => roles.includes(userRole.role));

  if (!hasRole) {
    throw new AppError("FORBIDDEN", "Permessi insufficienti.", 403);
  }

  return user;
}

export async function requireRoleForPage(role: ApplicationRole) {
  try {
    return await requireRole(role);
  } catch (error) {
    if (error instanceof AppError && error.code === "UNAUTHORIZED") {
      redirect("/login");
    }

    throw error;
  }
}

export async function requireAnyRoleForPage(roles: ApplicationRole[]) {
  try {
    return await requireAnyRole(roles);
  } catch (error) {
    if (error instanceof AppError && error.code === "UNAUTHORIZED") {
      redirect("/login");
    }

    throw error;
  }
}

export async function requirePrincipal(): Promise<AuthorizationPrincipal> {
  const session = await requireSession();
  const principal = await resolvePrincipal(session.user.id);
  if (!principal) {
    throw new AppError("UNAUTHORIZED", "Utente non disponibile.", 401);
  }
  return principal;
}

export async function requirePrincipalForPage() {
  try {
    return await requirePrincipal();
  } catch (error) {
    if (error instanceof AppError && error.code === "UNAUTHORIZED") {
      redirect("/login");
    }

    throw error;
  }
}

export async function requireCapability(permission: PermissionKey, resource?: ResourceScope) {
  const principal = await requirePrincipal();
  return assertCapability(principal, permission, resource);
}

export async function requireScopedCapability(permission: PermissionKey, resource: ResourceScope) {
  return requireCapability(permission, resource);
}

export async function requireAnyCapability(permissions: PermissionKey[], resource?: ResourceScope) {
  const principal = await requirePrincipal();
  const allowed = permissions.some((permission) => principalCan(principal, permission, resource));
  if (!allowed) {
    throw new AppError("FORBIDDEN", "Permessi insufficienti.", 403);
  }
  return principal;
}

export async function requireAnyCapabilityForPage(
  permissions: PermissionKey[],
  resource?: ResourceScope,
) {
  try {
    return await requireAnyCapability(permissions, resource);
  } catch (error) {
    if (error instanceof AppError && error.code === "UNAUTHORIZED") {
      redirect("/login");
    }
    if (error instanceof AppError && error.code === "FORBIDDEN") {
      redirect("/dashboard");
    }
    throw error;
  }
}

/** Capability + resource from DB, then reject a global non-ADMIN assignment on write keys. */
export async function requireScopedWrite(permission: PermissionKey, resource: ResourceScope) {
  const principal = await requireCapability(permission, resource);
  if (!coveringAssignmentAllowsScopedWrite(principal.assignments, permission, resource)) {
    throw new AppError(
      "FORBIDDEN",
      "Serve uno scope di torneo o scuola: un'assegnazione globale non basta.",
      403,
    );
  }
  return principal;
}

export async function requireScopedWriteForPage(permission: PermissionKey, resource: ResourceScope) {
  try {
    return await requireScopedWrite(permission, resource);
  } catch (error) {
    if (error instanceof AppError && error.code === "UNAUTHORIZED") {
      redirect("/login");
    }
    if (error instanceof AppError && error.code === "FORBIDDEN") {
      redirect("/dashboard");
    }
    throw error;
  }
}

export async function requireCapabilityForPage(permission: PermissionKey, resource?: ResourceScope) {
  try {
    return await requireCapability(permission, resource);
  } catch (error) {
    if (error instanceof AppError && error.code === "UNAUTHORIZED") {
      redirect("/login");
    }
    if (error instanceof AppError && error.code === "FORBIDDEN") {
      redirect("/dashboard");
    }

    throw error;
  }
}

export function isOnboardingComplete(user: {
  name: string | null;
  surname: string | null;
  schoolId: string | null;
  roles: Array<{ role: ApplicationRole; isPrimary: boolean }>;
}) {
  return Boolean(
    user.name && user.surname && user.schoolId && user.roles.some(({ isPrimary }) => isPrimary),
  );
}
