import type { Route } from "next";

import type { ApplicationRole } from "@/types/auth";
import type { PermissionKey } from "@/features/auth/lib/permission-catalog";
import { permissionSatisfied } from "@/features/auth/lib/permission-merge";

export type NavIconName =
  | "house"
  | "volleyball"
  | "chart-no-axes-column"
  | "coins"
  | "layout-dashboard"
  | "users"
  | "user-round"
  | "clipboard-list"
  | "message-square"
  | "shield";

export type TaskNavigationItemConfig = {
  id: string;
  label: string;
  href: Route;
  icon: NavIconName;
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
    icon: "house",
    activePath: "/dashboard",
  },
  {
    id: "fanta",
    label: "Fanta",
    href: "/fanta" as Route,
    icon: "volleyball",
    activePath: "/fanta",
    matchPrefix: true,
  },
  {
    id: "ranking",
    label: "Ranking",
    href: "/ranking",
    icon: "chart-no-axes-column",
    activePath: "/ranking",
  },
  {
    id: "altro",
    label: "LP",
    href: "/altro" as Route,
    icon: "coins",
    activePath: "/altro",
    matchPrefix: true,
  },
];

export const playerWorkspaceNavItems: TaskNavigationItemConfig[] = [
  {
    id: "player-overview",
    label: "Overview",
    href: "/player-workspace" as Route,
    icon: "layout-dashboard",
    permission: "player.self.read",
  },
  {
    id: "player-team",
    label: "Squadra",
    href: "/player-workspace/team" as Route,
    icon: "users",
    permission: "player.self.read",
  },
  {
    id: "player-matches",
    label: "Partite",
    href: "/player-workspace/matches" as Route,
    icon: "volleyball",
    permission: "player.self.read",
  },
  {
    id: "player-profile",
    label: "Profilo",
    href: "/player-workspace" as Route,
    icon: "user-round",
    permission: "player.self.read",
  },
];

export const representativeWorkspaceNavItems: TaskNavigationItemConfig[] = [
  {
    id: "rep-dashboard",
    label: "Dashboard",
    href: "/representative" as Route,
    icon: "layout-dashboard",
    permission: "school.dashboard.read",
  },
  {
    id: "rep-team",
    label: "Squadra",
    href: "/representative/team" as Route,
    icon: "users",
    permission: "team.scoped.read",
  },
  {
    id: "rep-applications",
    label: "Candidature",
    href: "/representative/applications" as Route,
    icon: "clipboard-list",
    permission: "school.dashboard.read",
  },
  {
    id: "rep-comms",
    label: "Comunicazioni",
    href: "/representative/communications" as Route,
    icon: "message-square",
    permission: "school.dashboard.read",
  },
];

export const staffWorkspaceNavItems: TaskNavigationItemConfig[] = [
  {
    id: "staff-today",
    label: "Oggi",
    href: "/staff" as Route,
    icon: "layout-dashboard",
    permission: "staff.shift.self.read",
  },
  {
    id: "staff-shifts",
    label: "Turni",
    href: "/staff/shifts" as Route,
    icon: "shield",
    permission: "staff.shift.self.read",
  },
  {
    id: "staff-checkin",
    label: "Check-in",
    href: "/staff/check-in" as Route,
    icon: "clipboard-list",
    permission: "staff.checkin.self",
  },
  {
    id: "staff-comms",
    label: "Comunicazioni",
    href: "/staff/communications" as Route,
    icon: "message-square",
    permission: "staff.shift.self.read",
  },
];

export const sponsorWorkspaceNavItems: TaskNavigationItemConfig[] = [
  {
    id: "sponsor-dashboard",
    label: "Dashboard",
    href: "/sponsor" as Route,
    icon: "layout-dashboard",
    permission: "partner.self.read",
  },
  {
    id: "sponsor-initiatives",
    label: "Attivazioni",
    href: "/sponsor/initiatives" as Route,
    icon: "coins",
    permission: "sponsor.initiative.manage",
  },
  {
    id: "sponsor-content",
    label: "Contenuti",
    href: "/sponsor/content" as Route,
    icon: "message-square",
    permission: "partner.self.update",
  },
  {
    id: "sponsor-reports",
    label: "Report",
    href: "/sponsor/reports" as Route,
    icon: "chart-no-axes-column",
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
  if (permissionSatisfied(granted, "sponsor.initiative.manage")) return "/admin/leghe";
  if (permissionSatisfied(granted, "fanta.sandbox.manage")) return "/admin/fanta";
  if (
    permissionSatisfied(granted, "fanta.admin.read") ||
    permissionSatisfied(granted, "competition.manage")
  ) {
    return "/admin";
  }
  return null;
}

type ControlCenterHref =
  | "/admin/ruoli"
  | "/admin/verifiche"
  | "/admin/economy"
  | "/admin/leghe"
  | "/admin/fanta"
  | "/admin/fan"
  | "/admin/gol";

export function controlCenterSectionLinks(granted: ReadonlySet<string>): Array<{
  href: ControlCenterHref;
  label: string;
  description: string;
}> {
  const links: Array<{
    href: ControlCenterHref;
    label: string;
    description: string;
  }> = [];
  if (
    permissionSatisfied(granted, "role.assignment.manage") ||
    permissionSatisfied(granted, "role.assignment.scoped")
  ) {
    links.push({
      href: "/admin/ruoli",
      label: "Ruoli",
      description: "Assegna e revoca staff e rappresentanti.",
    });
  }
  if (permissionSatisfied(granted, "team.application.review")) {
    links.push({
      href: "/admin/verifiche",
      label: "Verifiche",
      description: "Candidature e verifica giocatori.",
    });
  }
  if (permissionSatisfied(granted, "economy.overview.read")) {
    links.push({
      href: "/admin/economy",
      label: "Economy",
      description: "Fonti, livelli, catalogo e movimenti.",
    });
  }
  if (permissionSatisfied(granted, "sponsor.initiative.manage")) {
    links.push({
      href: "/admin/leghe",
      label: "Leghe sponsor",
      description: "Partner e iniziative.",
    });
  }
  if (permissionSatisfied(granted, "fanta.sandbox.manage")) {
    links.push({
      href: "/admin/fanta",
      label: "Fanta Sandbox",
      description: "Simulatore e controllo Fanta.",
    });
  }
  if (permissionSatisfied(granted, "content.publish")) {
    links.push({
      href: "/admin/fan",
      label: "Fan extra",
      description: "Candidati della settimana e MVP.",
    });
    links.push({
      href: "/admin/gol",
      label: "Gol della settimana",
      description: "Clip, approvazione e votazione.",
    });
  }
  return links;
}
