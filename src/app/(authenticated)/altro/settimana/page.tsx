import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { isOnboardingComplete, requireUserForPage } from "@/features/auth/server/guards";
import { WeekPage } from "@/features/fan/components/week-page";
import { getGoalClipsFanView, getWeeklyFanView } from "@/features/fan/server";
import {
  getPublishedSponsors,
  resolveLeonessaCupCompetitionId,
} from "@/features/sponsors/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Giocatore della settimana | Leonessa",
};

export default async function WeeklyFanPage() {
  const user = await requireUserForPage();
  if (!isOnboardingComplete(user)) {
    redirect("/onboarding");
  }
  const view = await getWeeklyFanView({
    userId: user.id,
    emailVerified: Boolean(user.emailVerified),
  });
  const goals = await getGoalClipsFanView({
    userId: user.id,
    emailVerified: Boolean(user.emailVerified),
    weekKey: view.weekKey,
  });
  const competitionId = await resolveLeonessaCupCompetitionId();
  const potwSponsors = await getPublishedSponsors(
    "POTW_AWARD",
    competitionId ? { competitionId } : undefined,
  );
  return <WeekPage goals={goals} initial={view} sponsors={potwSponsors} userId={user.id} />;
}
