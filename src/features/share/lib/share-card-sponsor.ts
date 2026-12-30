import type { PublishedSponsorDto } from "@/features/sponsors/lib/dto";

import {
  isSponsoredShareCard,
  shareCardKindSupportsSponsor,
  shareCardShowsResolvedPlayerName,
  type ShareCardData,
  type ShareCardKind,
  type ShareCardSponsor,
} from "./share-card-domain";

export function publishedToShareCardSponsor(
  sponsors: readonly Pick<PublishedSponsorDto, "partnerName" | "logoUrl" | "label">[],
): ShareCardSponsor | null {
  const first = sponsors[0];
  if (!first) return null;
  return {
    name: first.partnerName,
    logoUrl: first.logoUrl,
    label: first.label || "Offerto da",
  };
}

export function shareCardSponsorForKind(
  kind: ShareCardKind,
  sponsors: readonly Pick<PublishedSponsorDto, "partnerName" | "logoUrl" | "label">[],
): ShareCardSponsor | null {
  if (!shareCardKindSupportsSponsor(kind)) return null;
  return publishedToShareCardSponsor(sponsors);
}

export function attachShareCardSponsor(
  data: ShareCardData,
  sponsor: ShareCardSponsor | null,
): ShareCardData {
  if (!isSponsoredShareCard(data)) return data;
  if (shareCardShowsResolvedPlayerName(data)) {
    return { ...data, sponsor: null };
  }
  return { ...data, sponsor };
}
