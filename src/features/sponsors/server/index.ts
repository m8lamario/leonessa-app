export {
  defaultCompetitionId,
  listAdminCompetitions,
  listAdminPlacements,
  createPlacementDraft,
  updatePlacementDraft,
  publishPlacement,
  unpublishPlacement,
  archivePlacement,
  softDeletePlacement,
  getPlacementResource,
} from "./admin-placement-service";
export {
  getPublishedSponsors,
  listPublishedSponsors,
  listPublishedPartnerPage,
  hasPublishedPartnerPage,
  resolveLeonessaCupCompetitionId,
} from "./public-sponsors";
export {
  createPartnerLogoUploadSignature,
  savePartnerLogo,
  sponsorLogoUploadConfigured,
  configuredCloudName,
} from "./partner-logo-service";
