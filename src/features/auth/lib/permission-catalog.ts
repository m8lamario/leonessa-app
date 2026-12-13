import type { ApplicationRole } from "@/types/auth";

export const PERMISSION_KEYS = [
  "profile.self.read",
  "profile.self.update",
  "profile.public.read",
  "account.settings.read",
  "account.settings.update",
  "application.self.read",
  "application.self.create",
  "application.self.withdraw",
  "role.assignment.read",
  "role.assignment.manage",
  "role.assignment.scoped",
  "permission.catalog.manage",
  "permission.assignment.manage",
  "competition.public.read",
  "competition.scoped.read",
  "competition.manage",
  "match.public.read",
  "match.official.update",
  "match.event.manage",
  "event.public.read",
  "event.manage",
  "ranking.public.read",
  "ranking.recalculate",
  "school.public.read",
  "school.dashboard.read",
  "school.manage",
  "team.public.read",
  "team.scoped.read",
  "team.profile.update",
  "team.application.review",
  "team.roster.manage",
  "player.public.read",
  "player.self.read",
  "player.self.update",
  "player.manage",
  "staff.shift.self.read",
  "staff.shift.self.confirm",
  "staff.checkin.self",
  "staff.shift.manage",
  "staff.assignment.manage",
  "staff.checkin.record",
  "staff.attendance.read",
  "staff.communication.publish",
  "economy.self.read",
  "economy.overview.read",
  "economy.transaction.read",
  "economy.source.manage",
  "economy.level.manage",
  "economy.adjust",
  "reward.catalog.read",
  "reward.redeem",
  "reward.catalog.manage",
  "reward.redemption.manage",
  "economy.fanta-reward.manage",
  "fanta.self.read",
  "fanta.self.manage",
  "fanta.admin.read",
  "fanta.sandbox.manage",
  "fanta.scoring.execute",
  "fanta.market.configure",
  "fanta.replay.execute",
  "notification.self.read",
  "notification.preference.update",
  "communication.scoped.publish",
  "communication.global.publish",
  "content.public.read",
  "content.draft.manage",
  "content.publish",
  "partner.self.read",
  "partner.self.update",
  "partner.manage",
  "sponsor.initiative.manage",
  "sponsor.report.aggregate.read",
  "document.self.read",
  "document.scoped.read",
  "document.manage",
  "accreditation.self.read",
  "accreditation.manage",
  "accreditation.scan",
  "audit.read",
  "system.settings.manage",
  "system.health.read",
  "data.export.personal",
  "data.export.operational",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export type PermissionRisk = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type PermissionDefinition = {
  key: PermissionKey;
  description: string;
  risk: PermissionRisk;
};

export const PERMISSION_DEFINITIONS: PermissionDefinition[] = PERMISSION_KEYS.map((key) => ({
  key,
  description: key,
  risk: riskFor(key),
}));

function riskFor(key: PermissionKey): PermissionRisk {
  if (
    key.startsWith("permission.") ||
    key === "role.assignment.manage" ||
    key === "system.settings.manage" ||
    key === "economy.adjust" ||
    key === "fanta.replay.execute" ||
    key === "data.export.operational"
  ) {
    return "CRITICAL";
  }
  if (
    key.endsWith(".manage") ||
    key === "economy.source.manage" ||
    key === "match.official.update" ||
    key === "fanta.sandbox.manage" ||
    key === "fanta.scoring.execute" ||
    key === "team.application.review" ||
    key === "role.assignment.scoped"
  ) {
    return "HIGH";
  }
  if (key.includes(".self.") || key.endsWith(".public.read") || key === "reward.catalog.read") {
    return "LOW";
  }
  return "MEDIUM";
}

export const USER_BASE_PERMISSIONS: PermissionKey[] = [
  "profile.self.read",
  "profile.self.update",
  "profile.public.read",
  "account.settings.read",
  "account.settings.update",
  "application.self.read",
  "application.self.create",
  "application.self.withdraw",
  "competition.public.read",
  "match.public.read",
  "event.public.read",
  "ranking.public.read",
  "school.public.read",
  "team.public.read",
  "player.public.read",
  "economy.self.read",
  "reward.catalog.read",
  "reward.redeem",
  "notification.self.read",
  "notification.preference.update",
  "fanta.self.read",
  "fanta.self.manage",
  "content.public.read",
];

export const PLAYER_EXTRA_PERMISSIONS: PermissionKey[] = ["player.self.read", "player.self.update"];

export const SCHOOL_REP_EXTRA_PERMISSIONS: PermissionKey[] = [
  "school.dashboard.read",
  "team.scoped.read",
  "team.profile.update",
  "team.roster.manage",
];

export const STAFF_EXTRA_PERMISSIONS: PermissionKey[] = [
  "staff.shift.self.read",
  "staff.shift.self.confirm",
  "staff.checkin.self",
  "match.event.manage",
  "match.official.update",
];

export const STAFF_MANAGER_BUNDLE: PermissionKey[] = [
  "staff.shift.manage",
  "staff.assignment.manage",
  "staff.checkin.record",
  "staff.attendance.read",
  "staff.communication.publish",
];

export const ORGANIZER_EXTRA_PERMISSIONS: PermissionKey[] = [
  "competition.scoped.read",
  "competition.manage",
  "match.event.manage",
  "event.manage",
  "ranking.recalculate",
  "school.dashboard.read",
  "school.manage",
  "team.scoped.read",
  "team.profile.update",
  "team.roster.manage",
  "team.application.review",
  "player.manage",
  "match.official.update",
  "role.assignment.scoped",
  "staff.shift.manage",
  "staff.assignment.manage",
  "staff.checkin.record",
  "staff.attendance.read",
  "staff.communication.publish",
  "communication.scoped.publish",
  "fanta.admin.read",
  "content.draft.manage",
  "system.health.read",
];

/** ADR-038 plus Sandbox/replay and global partner/kickoff: never in ORGANIZER default seed. */
export const ORGANIZER_EXCLUDED_PERMISSIONS: PermissionKey[] = [
  "role.assignment.manage",
  "permission.catalog.manage",
  "permission.assignment.manage",
  "system.settings.manage",
  "economy.source.manage",
  "economy.level.manage",
  "economy.adjust",
  "economy.fanta-reward.manage",
  "reward.catalog.manage",
  "reward.redemption.manage",
  "fanta.sandbox.manage",
  "fanta.replay.execute",
  "partner.manage",
  "communication.global.publish",
];

/** Optional ORGANIZER grants — not seeded by default. */
export const ORGANIZER_OPTIONAL_GRANTS: PermissionKey[] = [
  "audit.read",
  "economy.overview.read",
  "economy.transaction.read",
  "fanta.scoring.execute",
];

function unique(keys: PermissionKey[]): PermissionKey[] {
  return [...new Set(keys)];
}

export const ROLE_PERMISSION_GRANTS: Record<ApplicationRole, PermissionKey[]> = {
  USER: unique(USER_BASE_PERMISSIONS),
  PLAYER: unique([...USER_BASE_PERMISSIONS, ...PLAYER_EXTRA_PERMISSIONS]),
  SCHOOL_REP: unique([...USER_BASE_PERMISSIONS, ...SCHOOL_REP_EXTRA_PERMISSIONS]),
  STAFF: unique([...USER_BASE_PERMISSIONS, ...STAFF_EXTRA_PERMISSIONS]),
  ORGANIZER: unique([...USER_BASE_PERMISSIONS, ...ORGANIZER_EXTRA_PERMISSIONS]),
  ADMIN: [...PERMISSION_KEYS],
};

export function isPermissionKey(value: string): value is PermissionKey {
  return (PERMISSION_KEYS as readonly string[]).includes(value);
}
