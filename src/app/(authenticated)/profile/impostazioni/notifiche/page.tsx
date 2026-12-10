import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { isOnboardingComplete, requireUserForPage } from "@/features/auth/server/guards";
import { NotificationSettingsPage } from "@/features/profile/components/notification-settings-page";
import { getNotificationPreferences } from "@/features/notifications/server/preference-service";
import { getVapidPublicKey } from "@/features/notifications/server/web-push";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Notifiche | Leonessa",
};

export default async function ImpostazioniNotifichePage() {
  const user = await requireUserForPage();
  if (!isOnboardingComplete(user)) {
    redirect("/onboarding");
  }

  const preferences = await getNotificationPreferences(user.id);
  return (
    <NotificationSettingsPage initialPreferences={preferences} vapidPublicKey={getVapidPublicKey()} />
  );
}
