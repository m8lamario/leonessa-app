import type { PermissionKey } from "./permission-catalog";

export const CAPABILITY = {
  economyOverview: "economy.overview.read",
  economyTransaction: "economy.transaction.read",
  economySource: "economy.source.manage",
  economyLevel: "economy.level.manage",
  economyAdjust: "economy.adjust",
  rewardCatalogManage: "reward.catalog.manage",
  rewardRedemptionManage: "reward.redemption.manage",
  economyFantaReward: "economy.fanta-reward.manage",
  fantaSandbox: "fanta.sandbox.manage",
  fantaScoring: "fanta.scoring.execute",
  partnerManage: "partner.manage",
  sponsorInitiative: "sponsor.initiative.manage",
  communicationGlobal: "communication.global.publish",
} as const satisfies Record<string, PermissionKey>;

export const INVENTORIED_ROUTE_CAPABILITIES = {
  "api.admin.economy.overview": CAPABILITY.economyOverview,
  "api.admin.economy.transactions": CAPABILITY.economyTransaction,
  "api.admin.economy.configs": CAPABILITY.economySource,
  "api.admin.economy.levels": CAPABILITY.economyLevel,
  "api.admin.economy.adjust": CAPABILITY.economyAdjust,
  "api.admin.economy.rewards": CAPABILITY.rewardCatalogManage,
  "api.admin.economy.redemptions": CAPABILITY.rewardRedemptionManage,
  "api.admin.economy.fanta-rules": CAPABILITY.economyFantaReward,
  "api.admin.fanta": CAPABILITY.fantaSandbox,
  "api.admin.leagues": CAPABILITY.sponsorInitiative,
  "api.admin.partners": CAPABILITY.partnerManage,
  "api.internal.fanta.scoring": CAPABILITY.fantaScoring,
  "api.internal.notifications.kickoff": CAPABILITY.communicationGlobal,
  "api.dev.sandbox": CAPABILITY.fantaSandbox,
  "page.admin.economy": CAPABILITY.economyOverview,
  "page.admin.fanta": CAPABILITY.fantaSandbox,
  "page.admin.leghe": CAPABILITY.sponsorInitiative,
  "page.admin.sandbox": CAPABILITY.fantaSandbox,
} as const satisfies Record<string, PermissionKey>;
