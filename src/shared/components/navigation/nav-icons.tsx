"use client";

import {
  ChartNoAxesColumn,
  ClipboardList,
  Coins,
  House,
  LayoutDashboard,
  MessageSquare,
  Shield,
  UserRound,
  Users,
  Volleyball,
  type LucideIcon,
} from "lucide-react";

import type { NavIconName } from "./workspace-nav.config";

const NAV_ICONS = {
  house: House,
  volleyball: Volleyball,
  "chart-no-axes-column": ChartNoAxesColumn,
  coins: Coins,
  "layout-dashboard": LayoutDashboard,
  users: Users,
  "user-round": UserRound,
  "clipboard-list": ClipboardList,
  "message-square": MessageSquare,
  shield: Shield,
} as const satisfies Record<NavIconName, LucideIcon>;

type NavIconProps = {
  name: NavIconName;
  size?: number;
  strokeWidth?: number;
};

export function NavIcon({ name, size = 22, strokeWidth = 2 }: NavIconProps) {
  const Icon = NAV_ICONS[name];
  if (!Icon) {
    throw new Error(`Unknown navigation icon: ${String(name)}`);
  }

  return <Icon aria-hidden="true" size={size} strokeWidth={strokeWidth} />;
}
