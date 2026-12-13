import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireScopedWriteForPage } from "@/features/auth/server/guards";
import { resolveLeonessaCup } from "@/features/auth/server/role-assignment-service";
import { VerificationsPanel } from "@/features/admin/components/verifications-panel";
import { listVerificationQueue } from "@/features/team/server/verification-service";

export const dynamic = "force-dynamic";

export default async function AdminVerificationsPage() {
  const competition = await resolveLeonessaCup();
  const principal = await requireScopedWriteForPage(CAPABILITY.teamApplicationReview, {
    competitionId: competition.id,
  });
  const queue = await listVerificationQueue(principal);

  return (
    <VerificationsPanel
      competitionName={queue.competition.name}
      pending={queue.pending}
      verified={queue.verified}
    />
  );
}
