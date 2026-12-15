export const SPONSOR_ADMIN_AUDIT_RATE_LIMIT = 200;
export const SPONSOR_ADMIN_AUDIT_WINDOW_MS = 60 * 60 * 1000;
export const SPONSOR_ADMIN_AUDIT_ENTITY_TYPES = ["Partner", "SponsorPlacement"] as const;
export const SPONSOR_ADMIN_AUDIT_ACTIONS = ["CREATE", "UPDATE", "DELETE", "PUBLISH"] as const;
