import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireScopedWriteForPage } from "@/features/auth/server/guards";
import { LEONESSA_CUP_CANONICAL_SLUG } from "@/features/cup/lib/competition-identifiers";
import { StaffMatchList } from "@/features/matches/components/staff-match-list";
import { listStaffMatches } from "@/features/matches/server/official-mutation-service";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const competition = await prisma.competition.findFirst({
    where: { slug: LEONESSA_CUP_CANONICAL_SLUG, deletedAt: null },
    select: { id: true },
  });
  if (!competition) {
    throw new AppError("NOT_FOUND", "Torneo non trovato.", 404);
  }
  const principal = await requireScopedWriteForPage(CAPABILITY.matchOfficialUpdate, {
    competitionId: competition.id,
  });
  const matches = await listStaffMatches(principal);
  return <StaffMatchList matches={matches} />;
}
