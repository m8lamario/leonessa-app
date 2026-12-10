import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthCard } from "@/features/auth/components/auth-card";
import { FanOnboardingForm } from "@/features/auth/components/fan-onboarding-form";
import {
  getFanOnboardingState,
  listFanOnboardingTeams,
  needsFanOnboarding,
} from "@/features/auth/server/fan-onboarding-service";
import { getAuthSession, isOnboardingComplete } from "@/features/auth/server/guards";
import { isWebPushConfigured, getVapidPublicKey } from "@/features/notifications/server/web-push";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Onboarding tifoso | Leonessa",
};

export default async function FanOnboardingPage() {
  const session = await getAuthSession();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: { roles: { where: { revokedAt: null } } },
  });
  if (!user) {
    redirect("/login");
  }
  if (!isOnboardingComplete(user)) {
    redirect("/onboarding");
  }

  const fanState = await getFanOnboardingState(user.id);
  if (!needsFanOnboarding(fanState)) {
    redirect("/dashboard");
  }

  const teams = await listFanOnboardingTeams(user.id);

  return (
    <AuthCard title="Diventa tifoso">
      <FanOnboardingForm
        teams={teams}
        userId={user.id}
        vapidPublicKey={getVapidPublicKey()}
        webPushAvailable={isWebPushConfigured()}
      />
    </AuthCard>
  );
}
