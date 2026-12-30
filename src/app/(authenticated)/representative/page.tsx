import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requirePrincipalForPage, requireScopedWriteForPage } from "@/features/auth/server/guards";
import { RepresentativeRoster } from "@/features/team/components/representative-roster";
import { getRepresentativeRoster } from "@/features/team/server/roster-service";

export const dynamic = "force-dynamic";

export default async function RepresentativePage() {
  const principal = await requirePrincipalForPage();
  const roster = await getRepresentativeRoster(principal);
  await requireScopedWriteForPage(CAPABILITY.teamRosterManage, {
    schoolId: roster.team.schoolId,
    competitionId: roster.team.competitionId,
  });
  return (
    <RepresentativeRoster
      teamName={roster.team.name}
      schoolName={roster.team.school.name}
      members={roster.members}
      pending={roster.pending}
      rosterLocked={roster.rosterLocked}
    />
  );
}
