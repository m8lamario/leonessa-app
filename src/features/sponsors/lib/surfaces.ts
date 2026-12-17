import type { SponsorPlacementSurface } from "@prisma/client";

export const SPONSOR_PLACEMENT_SURFACES = [
  "MATCH_LIVE",
  "SCHOOL_RANKING",
  "PARTNER_PAGE",
  "MVP_AWARD",
  "POTW_AWARD",
  "SHARE_CARD",
] as const satisfies readonly [SponsorPlacementSurface, ...SponsorPlacementSurface[]];

export const SURFACE_LABELS: Record<SponsorPlacementSurface, string> = {
  MATCH_LIVE: "Partita live",
  SCHOOL_RANKING: "Classifica scuole",
  PARTNER_PAGE: "Pagina partner",
  MVP_AWARD: "MVP partita",
  POTW_AWARD: "Giocatore della settimana",
  SHARE_CARD: "Card condivisibili",
};

export const PLACEMENT_STATUS_LABELS = {
  DRAFT: "Bozza",
  PUBLISHED: "Pubblicata",
  ARCHIVED: "Archiviata",
} as const;

export const DEFAULT_PLACEMENT_LABEL = "Offerto da";
