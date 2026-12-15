import type { SponsorPlacementStatus, SponsorPlacementSurface } from "@prisma/client";

import type { PublishedSponsorDto } from "../lib/dto";

export type { PublishedSponsorDto };

export type PartnerPageEntry = PublishedSponsorDto & {
  description: string | null;
};

export type AdminCompetitionOption = {
  id: string;
  name: string;
  slug: string;
};

export type AdminPlacement = {
  id: string;
  partnerId: string;
  partnerName: string;
  partnerActive: boolean;
  partnerHasLogo: boolean;
  partnerLogoUrl: string | null;
  partnerWebsiteUrl: string | null;
  competitionId: string | null;
  competitionSlug: string | null;
  competitionName: string | null;
  surface: SponsorPlacementSurface;
  status: SponsorPlacementStatus;
  sortOrder: number;
  label: string;
  startsAt: string | null;
  endsAt: string | null;
  publishedAt: string | null;
  createdAt: string;
};

export type PlacementDraftInput = {
  partnerId: string;
  competitionId?: string | null;
  surface: SponsorPlacementSurface;
  sortOrder?: number;
  label?: string;
  startsAt?: string | null;
  endsAt?: string | null;
};
