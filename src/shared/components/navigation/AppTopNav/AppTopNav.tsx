import { Coins } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Logo } from "@/shared/components/common/Logo/Logo";
import { formatEconomyAmount } from "@/features/rewards/format";

import { NavPendingBeacon } from "../nav-progress";
import { AccountMenu } from "./AccountMenu";
import type { AccountContextOption } from "./account-menu.model";
import styles from "./AppTopNav.module.css";

export type AppTopNavProps = {
  userId: string;
  userInitials: string;
  lpBalance: number;
  xp: number;
  unreadCount: number;
  contexts: AccountContextOption[];
  controlCenterHref: string | null;
};

export function AppTopNav({
  userId,
  userInitials,
  lpBalance,
  xp,
  unreadCount,
  contexts,
  controlCenterHref,
}: AppTopNavProps) {
  const formattedLp = formatEconomyAmount(lpBalance);
  const formattedXp = formatEconomyAmount(xp);
  const compactXp = formatEconomyAmount(xp, true);

  return (
    <header className={styles.nav}>
      <Logo />
      <div className={styles.actions}>
        <span className={styles.xpBalance} aria-label={`${formattedXp} XP`} role="status">
          <span className={styles.xpFull}>{formattedXp}</span>
          <span className={styles.xpCompact}>{compactXp}</span>
          <span className={styles.xpUnit}>XP</span>
        </span>
        <Link
          aria-label={`Saldo ${formattedLp} LP`}
          className={styles.lpBalance}
          href={"/altro/premi" as Route}
          transitionTypes={["nav-forward"]}
        >
          <NavPendingBeacon />
          <Coins aria-hidden="true" size={16} strokeWidth={2} />
          <span className={styles.lpAmount}>{formattedLp}</span>
          <span className={styles.lpUnit}>LP</span>
        </Link>
        <AccountMenu
          controlCenterHref={controlCenterHref}
          contexts={contexts}
          unreadCount={unreadCount}
          userId={userId}
          userInitials={userInitials}
        />
      </div>
    </header>
  );
}
