import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { isOnboardingComplete, requireUserForPage } from "@/features/auth/server/guards";
import { WeekPage } from "@/features/fan/components/week-page";
import { getWeeklyFanView } from "@/features/fan/server";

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
  return <WeekPage initial={view} userId={user.id} />;
}
