import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireScopedWriteForPage } from "@/features/auth/server/guards";
import { StaffMatchConsole } from "@/features/matches/components/staff-match-console";
import { getOfficialMatchSnapshot } from "@/features/matches/server/official-mutation-service";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export default async function StaffMatchPage({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  const match = await prisma.match.findFirst({
    where: { id: matchId, deletedAt: null },
    select: { competitionId: true },
  });
  if (!match) {
    throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
  }
  const principal = await requireScopedWriteForPage(CAPABILITY.matchOfficialUpdate, {
    competitionId: match.competitionId,
  });
  const snapshot = await getOfficialMatchSnapshot(principal, matchId);
  return <StaffMatchConsole initial={snapshot} />;
}
