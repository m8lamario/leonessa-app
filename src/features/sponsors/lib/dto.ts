export const PUBLISHED_SPONSOR_DTO_KEYS = [
  "placementId",
  "partnerName",
  "logoUrl",
  "websiteUrl",
  "label",
] as const;

export type PublishedSponsorDto = {
  placementId: string;
  partnerName: string;
  logoUrl: string | null;
  websiteUrl: string | null;
  label: string;
};

const FORBIDDEN_PERSONAL_KEYS = ["email", "userId", "firstName", "lastName", "surname"] as const;

export function publishedSponsorDto(input: {
  placementId: string;
  partnerName: string;
  logoUrl: string | null;
  websiteUrl: string | null;
  label: string;
}): PublishedSponsorDto {
  return {
    placementId: input.placementId,
    partnerName: input.partnerName,
    logoUrl: input.logoUrl,
    websiteUrl: input.websiteUrl,
    label: input.label || "Offerto da",
  };
}

export function dtoContainsPersonalKeys(value: object): boolean {
  const keys = collectKeys(value);
  return FORBIDDEN_PERSONAL_KEYS.some((key) => keys.has(key));
}

function collectKeys(value: unknown, acc: Set<string> = new Set()): Set<string> {
  if (!value || typeof value !== "object") return acc;
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, acc);
    return acc;
  }
  for (const [key, nested] of Object.entries(value)) {
    acc.add(key);
    collectKeys(nested, acc);
  }
  return acc;
}
