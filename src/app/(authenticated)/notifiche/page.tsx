import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { isOnboardingComplete, requireUserForPage } from "@/features/auth/server/guards";
import { InboxPage } from "@/features/notifications/components/inbox-page";
import { getInboxUnreadCount, listInboxNotifications } from "@/features/notifications/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Notifiche | Leonessa",
};

export default async function NotifichePage() {
  const user = await requireUserForPage();
  if (!isOnboardingComplete(user)) redirect("/onboarding");

  const [notifications, unreadCount] = await Promise.all([
    listInboxNotifications(user.id, 50),
    getInboxUnreadCount(user.id),
  ]);

  return <InboxPage initialNotifications={notifications} initialUnreadCount={unreadCount} />;
}
