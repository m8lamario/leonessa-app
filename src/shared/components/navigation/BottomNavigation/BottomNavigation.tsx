"use client";

import { usePathname } from "next/navigation";

import { BottomNavigationItem } from "./BottomNavigationItem";
import styles from "./BottomNavigation.module.css";
import type { TaskNavigationItemConfig } from "../workspace-nav.config";
import { isTaskNavItemActive, shouldHideConsumerNavOnPath, taskBarKindForRole } from "../workspace-nav.config";
import type { ApplicationRole } from "@/types/auth";

type BottomNavigationProps = {
  items: TaskNavigationItemConfig[] | null;
  activeRole?: ApplicationRole;
};

export function BottomNavigation({ items, activeRole = "USER" }: BottomNavigationProps) {
  const pathname = usePathname();

  if (!items || items.length === 0) return null;
  if (taskBarKindForRole(activeRole) === "consumer" && shouldHideConsumerNavOnPath(pathname)) {
    return null;
  }

  return (
    <nav className={styles.navigation} aria-label="Navigazione principale">
      {items.map((item) => (
        <BottomNavigationItem
          isActive={isTaskNavItemActive(pathname, item)}
          item={item}
          key={item.id}
        />
      ))}
    </nav>
  );
}
