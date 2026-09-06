import { requireUserForPage } from "@/features/auth/server/guards";
import { getInboxUnreadCount } from "@/features/notifications/server/inbox-service";
import { ReferralDeviceBootstrap } from "@/features/referral/components/referral-device-bootstrap";
import { RewardEventsProvider } from "@/features/rewards/components/reward-events-provider";
import { getUserLPProfile } from "@/features/rewards/server";
import { AppTopNav, BottomNavigation, ScreenLayout } from "@/shared/components";

import styles from "./authenticated-layout.module.css";

function buildUserInitials(name?: string | null, surname?: string | null) {
  return (
    [name, surname]
      .filter(Boolean)
      .map((value) => value?.slice(0, 1).toUpperCase())
      .join("") || "LC"
  );
}

export default async function AuthenticatedLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await requireUserForPage();
  const [lpProfile, unreadCount] = await Promise.all([
    getUserLPProfile(user.id),
    getInboxUnreadCount(user.id),
  ]);

  return (
    <ScreenLayout>
      <ReferralDeviceBootstrap />
      <RewardEventsProvider />
      <AppTopNav
        lpBalance={lpProfile.balance}
        unreadCount={unreadCount}
        userId={user.id}
        userInitials={buildUserInitials(user.name, user.surname)}
        xp={lpProfile.xp}
      />
      <div className={styles.content}>{children}</div>
      <BottomNavigation />
    </ScreenLayout>
  );
}
