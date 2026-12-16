import "server-only";

import { cache } from "react";
import type { Prisma, SponsorPlacementSurface } from "@prisma/client";

import { slugForLeonessaCupEdition } from "@/features/cup/lib/competition-identifiers";
import { prisma } from "@/lib/prisma";

import { publishedSponsorDto, type PublishedSponsorDto } from "../lib/dto";
import {
  isOpenWindow,
  MAX_PUBLISHED_PER_SURFACE,
  publishedCompetitionOr,
} from "../lib/placement-window";
import type { PartnerPageEntry } from "../types/sponsors";

const partnerPublicSelect = {
  name: true,
  logoUrl: true,
  websiteUrl: true,
  description: true,
  active: true,
  deletedAt: true,
} satisfies Prisma.PartnerSelect;

export async function resolveLeonessaCupCompetitionId(): Promise<string | null> {
  const row = await prisma.competition.findUnique({
    where: { slug: slugForLeonessaCupEdition("runtime") },
    select: { id: true },
  });
  return row?.id ?? null;
}

function publishedWhere(
  surface: SponsorPlacementSurface,
  competitionId: string | undefined,
  now: Date,
): Prisma.SponsorPlacementWhereInput {
  const and: Prisma.SponsorPlacementWhereInput[] = [
    { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
    { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
  ];
  if (competitionId) {
    and.push({ OR: publishedCompetitionOr(competitionId) });
  }
  return {
    surface,
    status: "PUBLISHED",
    deletedAt: null,
    AND: and,
    partner: {
      active: true,
      deletedAt: null,
    },
  };
}

export async function listPublishedSponsors(
  surface: SponsorPlacementSurface,
  options?: { competitionId?: string; now?: Date },
): Promise<PublishedSponsorDto[]> {
  const now = options?.now ?? new Date();
  const rows = await prisma.sponsorPlacement.findMany({
    where: publishedWhere(surface, options?.competitionId, now),
    orderBy: [{ sortOrder: "asc" }, { publishedAt: "asc" }],
    take: MAX_PUBLISHED_PER_SURFACE,
    select: {
      id: true,
      label: true,
      startsAt: true,
      endsAt: true,
      partner: { select: partnerPublicSelect },
    },
  });

  return rows
    .filter((row) => isOpenWindow({ startsAt: row.startsAt, endsAt: row.endsAt }, now))
    .filter((row) => row.partner.active && !row.partner.deletedAt)
    .map((row) =>
      publishedSponsorDto({
        placementId: row.id,
        partnerName: row.partner.name,
        logoUrl: row.partner.logoUrl,
        websiteUrl: row.partner.websiteUrl,
        label: row.label,
      }),
    );
}

export const getPublishedSponsors = cache(
  async (
    surface: SponsorPlacementSurface,
    options?: { competitionId?: string },
  ): Promise<PublishedSponsorDto[]> => listPublishedSponsors(surface, options),
);

export async function listPublishedPartnerPage(options?: {
  competitionId?: string;
  now?: Date;
}): Promise<PartnerPageEntry[]> {
  const now = options?.now ?? new Date();
  const rows = await prisma.sponsorPlacement.findMany({
    where: publishedWhere("PARTNER_PAGE", options?.competitionId, now),
    orderBy: [{ sortOrder: "asc" }, { publishedAt: "asc" }],
    take: MAX_PUBLISHED_PER_SURFACE,
    select: {
      id: true,
      label: true,
      startsAt: true,
      endsAt: true,
      partner: { select: partnerPublicSelect },
    },
  });

  return rows
    .filter((row) => isOpenWindow({ startsAt: row.startsAt, endsAt: row.endsAt }, now))
    .filter((row) => row.partner.active && !row.partner.deletedAt)
    .map((row) => ({
      ...publishedSponsorDto({
        placementId: row.id,
        partnerName: row.partner.name,
        logoUrl: row.partner.logoUrl,
        websiteUrl: row.partner.websiteUrl,
        label: row.label,
      }),
      description: row.partner.description,
    }));
}

export async function hasPublishedPartnerPage(options?: {
  competitionId?: string;
  now?: Date;
}): Promise<boolean> {
  const now = options?.now ?? new Date();
  const count = await prisma.sponsorPlacement.count({
    where: publishedWhere("PARTNER_PAGE", options?.competitionId, now),
  });
  return count > 0;
}
