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
import type { Route } from "next";

import type { ApplicationRole } from "@/types/auth";
import type { PermissionKey } from "@/features/auth/lib/permission-catalog";
import { permissionSatisfied } from "@/features/auth/lib/permission-merge";

export type TaskNavigationItemConfig = {
  id: string;
  label: string;
  href: Route;
  icon: LucideIcon;
  activePath?: string;
  matchPrefix?: boolean;
  badge?: number;
  permission?: PermissionKey;
};

export type TaskBarKind = "consumer" | "workspace" | "none";

export function taskBarKindForRole(role: ApplicationRole): TaskBarKind {
  if (role === "USER") return "consumer";
  if (role === "ADMIN" || role === "ORGANIZER") return "none";
  return "workspace";
}

export const consumerNavigationItems: TaskNavigationItemConfig[] = [
  {
    id: "home",
    label: "Home",
    href: "/dashboard",
    icon: House,
    activePath: "/dashboard",
  },
  {
    id: "fanta",
    label: "Fanta",
    href: "/fanta" as Route,
    icon: Volleyball,
    activePath: "/fanta",
    matchPrefix: true,
  },
  {
    id: "ranking",
    label: "Ranking",
    href: "/ranking",
    icon: ChartNoAxesColumn,
    activePath: "/ranking",
  },
  {
    id: "altro",
    label: "LP",
    href: "/altro" as Route,
    icon: Coins,
    activePath: "/altro",
    matchPrefix: true,
  },
];

export const playerWorkspaceNavItems: TaskNavigationItemConfig[] = [
  {
    id: "player-overview",
    label: "Overview",
    href: "/player-workspace" as Route,
    icon: LayoutDashboard,
    permission: "player.self.read",
  },
  {
    id: "player-team",
    label: "Squadra",
    href: "/player-workspace/team" as Route,
    icon: Users,
    permission: "player.self.read",
  },
  {
    id: "player-matches",
    label: "Partite",
    href: "/player-workspace/matches" as Route,
    icon: Volleyball,
    permission: "player.self.read",
  },
  {
    id: "player-profile",
    label: "Profilo",
    href: "/player-workspace" as Route,
    icon: UserRound,
    permission: "player.self.read",
  },
];

export const representativeWorkspaceNavItems: TaskNavigationItemConfig[] = [
  {
    id: "rep-dashboard",
    label: "Dashboard",
    href: "/representative" as Route,
    icon: LayoutDashboard,
    permission: "school.dashboard.read",
  },
  {
    id: "rep-team",
    label: "Squadra",
    href: "/representative/team" as Route,
    icon: Users,
    permission: "team.scoped.read",
  },
  {
    id: "rep-applications",
    label: "Candidature",
    href: "/representative/applications" as Route,
    icon: ClipboardList,
    permission: "school.dashboard.read",
  },
  {
    id: "rep-comms",
    label: "Comunicazioni",
    href: "/representative/communications" as Route,
    icon: MessageSquare,
    permission: "school.dashboard.read",
  },
];

export const staffWorkspaceNavItems: TaskNavigationItemConfig[] = [
  {
    id: "staff-today",
    label: "Oggi",
    href: "/staff" as Route,
    icon: LayoutDashboard,
    permission: "staff.shift.self.read",
  },
  {
    id: "staff-shifts",
    label: "Turni",
    href: "/staff/shifts" as Route,
    icon: Shield,
    permission: "staff.shift.self.read",
  },
  {
    id: "staff-checkin",
    label: "Check-in",
    href: "/staff/check-in" as Route,
    icon: ClipboardList,
    permission: "staff.checkin.self",
  },
  {
    id: "staff-comms",
    label: "Comunicazioni",
    href: "/staff/communications" as Route,
    icon: MessageSquare,
    permission: "staff.shift.self.read",
  },
];

export const sponsorWorkspaceNavItems: TaskNavigationItemConfig[] = [
  {
    id: "sponsor-dashboard",
    label: "Dashboard",
    href: "/sponsor" as Route,
    icon: LayoutDashboard,
    permission: "partner.self.read",
  },
  {
    id: "sponsor-initiatives",
    label: "Attivazioni",
    href: "/sponsor/initiatives" as Route,
    icon: Coins,
    permission: "sponsor.initiative.manage",
  },
  {
    id: "sponsor-content",
    label: "Contenuti",
    href: "/sponsor/content" as Route,
    icon: MessageSquare,
    permission: "partner.self.update",
  },
  {
    id: "sponsor-reports",
    label: "Report",
    href: "/sponsor/reports" as Route,
    icon: ChartNoAxesColumn,
    permission: "sponsor.report.aggregate.read",
  },
];

export function workspaceNavItemsForRole(role: ApplicationRole): TaskNavigationItemConfig[] {
  switch (role) {
    case "PLAYER":
      return playerWorkspaceNavItems;
    case "SCHOOL_REP":
      return representativeWorkspaceNavItems;
    case "STAFF":
      return staffWorkspaceNavItems;
    default:
      return [];
  }
}

export function filterNavByPermissions(
  items: TaskNavigationItemConfig[],
  granted: ReadonlySet<string>,
): TaskNavigationItemConfig[] {
  return items.filter((item) => !item.permission || permissionSatisfied(granted, item.permission));
}

export function resolveTaskBarItems(
  role: ApplicationRole,
  granted: ReadonlySet<string>,
): TaskNavigationItemConfig[] | null {
  const kind = taskBarKindForRole(role);
  if (kind === "none") return null;
  if (kind === "consumer") return consumerNavigationItems;
  return filterNavByPermissions(workspaceNavItemsForRole(role), granted);
}

export function shouldHideConsumerNavOnPath(pathname: string): boolean {
  return pathname === "/fanta/team" || pathname.startsWith("/fanta/team/");
}

export function isTaskNavItemActive(
  pathname: string,
  item: Pick<TaskNavigationItemConfig, "activePath" | "href" | "matchPrefix">,
) {
  const path = item.activePath ?? item.href;
  if (pathname === path) return true;
  return Boolean(item.matchPrefix && pathname.startsWith(`${path}/`));
}

export function firstControlCenterHref(granted: ReadonlySet<string>): string | null {
  if (permissionSatisfied(granted, "economy.overview.read")) return "/admin/economy";
  if (permissionSatisfied(granted, "sponsor.initiative.manage") || permissionSatisfied(granted, "partner.manage")) {
    return "/admin/leghe";
  }
  if (permissionSatisfied(granted, "fanta.sandbox.manage")) return "/admin/fanta";
  if (permissionSatisfied(granted, "fanta.admin.read") || permissionSatisfied(granted, "competition.manage")) {
    return "/admin";
  }
  return null;
}
