import Link from "next/link";

import { selection as hapticSelection } from "@/shared/lib/haptics";

import { NavIcon } from "../nav-icons";
import { NavPendingBeacon } from "../nav-progress";
import type { BottomNavigationItemConfig } from "./navigation.config";
import styles from "./BottomNavigation.module.css";

type BottomNavigationItemProps = {
  item: BottomNavigationItemConfig;
  isActive: boolean;
};

export function BottomNavigationItem({ item, isActive }: BottomNavigationItemProps) {
  return (
    <Link
      aria-current={isActive ? "page" : undefined}
      className={isActive ? styles.activeItem : styles.item}
      href={item.href}
      onClick={() => {
        if (!isActive) {
          void hapticSelection();
        }
      }}
      transitionTypes={["nav-forward"]}
    >
      <NavPendingBeacon />
      <span className={styles.icon}>
        <NavIcon name={item.icon} />
        {item.badge !== undefined && <span className={styles.badge}>{item.badge}</span>}
      </span>
      <span>{item.label}</span>
    </Link>
  );
}
