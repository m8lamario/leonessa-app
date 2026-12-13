import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireAnyCapabilityForPage } from "@/features/auth/server/guards";
import {
  listActiveRoleAssignments,
  listAssignableSchools,
  resolveLeonessaCup,
  roleAssignmentPageModel,
} from "@/features/auth/server/role-assignment-service";
import { RolesPanel } from "@/features/admin/components/roles-panel";
import type { UserRoleType } from "@prisma/client";

export const dynamic = "force-dynamic";

const FILTER_ROLES: UserRoleType[] = ["ORGANIZER", "STAFF", "SCHOOL_REP", "ADMIN"];

export default async function AdminRolesPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const principal = await requireAnyCapabilityForPage([
    CAPABILITY.roleAssignmentManage,
    CAPABILITY.roleAssignmentScoped,
  ]);
  const params = await searchParams;
  const requestedRole = FILTER_ROLES.includes(params.role as UserRoleType)
    ? (params.role as UserRoleType)
    : null;
  const model = roleAssignmentPageModel(principal);
  const competition = await resolveLeonessaCup();
  const [assignments, schools] = await Promise.all([
    listActiveRoleAssignments(principal, {
      role: requestedRole,
      competitionId: competition.id,
    }),
    listAssignableSchools(competition.id),
  ]);

  return (
    <RolesPanel
      assignments={assignments.map((row) => ({
        ...row,
        assignedAt: row.assignedAt.toISOString(),
      }))}
      assignableRoles={model.assignableRoles}
      schools={schools}
      competitionId={competition.id}
      competitionName={competition.name}
      isAdmin={model.isAdmin}
      roleFilter={requestedRole ?? ""}
    />
  );
}
