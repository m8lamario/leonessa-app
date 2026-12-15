import { notFound, redirect } from "next/navigation";

import { isOnboardingComplete, requireUserForPage } from "@/features/auth/server/guards";
import { getLiveMvpView, getLiveSupportView } from "@/features/fan/server";
import { LiveMatchPage, getLiveMatchView } from "@/features/matches";
import {
  getPublishedSponsors,
  resolveLeonessaCupCompetitionId,
} from "@/features/sponsors/server";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ matchId: string }> };

export default async function LiveMatchRoute({ params }: PageProps) {
  const user = await requireUserForPage();
  if (!isOnboardingComplete(user)) {
    redirect("/onboarding");
  }

  const { matchId } = await params;

  let match;
  try {
    match = await getLiveMatchView(matchId, user.id);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  const competitionId = await resolveLeonessaCupCompetitionId();
  const [support, mvp, liveSponsors, mvpSponsors] = await Promise.all([
    getLiveSupportView(matchId, user.id),
    getLiveMvpView(matchId, user.id),
    getPublishedSponsors("MATCH_LIVE", competitionId ? { competitionId } : undefined),
    getPublishedSponsors("MVP_AWARD", competitionId ? { competitionId } : undefined),
  ]);

  return (
    <LiveMatchPage
      emailVerified={Boolean(user.emailVerified)}
      liveSponsors={liveSponsors}
      match={match}
      mvp={mvp}
      mvpSponsors={mvpSponsors}
      support={support}
      userId={user.id}
    />
  );
}
