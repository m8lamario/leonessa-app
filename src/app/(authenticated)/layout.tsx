import { requirePrincipalForPage } from "@/features/auth/server/guards";
import { getAuthorizedContexts } from "@/features/auth/server/principal-service";
import { getInboxUnreadCount } from "@/features/notifications/server/inbox-service";
import { ReferralDeviceBootstrap } from "@/features/referral/components/referral-device-bootstrap";
import { RewardEventsProvider } from "@/features/rewards/components/reward-events-provider";
import { getUserLPProfile } from "@/features/rewards/server";
import { AppTopNav, BottomNavigation, ScreenLayout } from "@/shared/components";
import { NavProgressProvider } from "@/shared/components/navigation/nav-progress";
import { RouteCacheBust } from "@/shared/components/navigation/route-cache-bust";
import { firstControlCenterHref, resolveTaskBarItems } from "@/shared/components/navigation/workspace-nav.config";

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
  const principal = await requirePrincipalForPage();
  const granted = new Set<string>();
  for (const assignment of principal.assignments) {
    for (const permission of assignment.permissions) {
      granted.add(permission);
    }
  }
  const [lpProfile, unreadCount, contexts] = await Promise.all([
    getUserLPProfile(principal.userId),
    getInboxUnreadCount(principal.userId),
    getAuthorizedContexts(principal.userId),
  ]);
  const taskBar = resolveTaskBarItems(principal.activeAssignment.role, principal.activeAssignment.permissions);

  return (
    <ScreenLayout>
      <NavProgressProvider>
        <ReferralDeviceBootstrap />
        <RewardEventsProvider />
        <RouteCacheBust />
        <AppTopNav
          controlCenterHref={firstControlCenterHref(granted)}
          contexts={contexts?.contexts ?? []}
          lpBalance={lpProfile.balance}
          unreadCount={unreadCount}
          userId={principal.userId}
          userInitials={buildUserInitials(principal.user.name, principal.user.surname)}
          xp={lpProfile.xp}
        />
        <div className={styles.content}>{children}</div>
        <BottomNavigation activeRole={principal.activeAssignment.role} items={taskBar} />
      </NavProgressProvider>
    </ScreenLayout>
  );
}
