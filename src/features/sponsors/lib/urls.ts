import { normalizeLogoFormat } from "./logo-config";

export const WEBSITE_URL_MAX_LENGTH = 300;

export function configuredCloudinaryDeliveryPrefix(
  cloudName: string | undefined | null,
): string | null {
  const trimmed = cloudName?.trim();
  if (!trimmed) return null;
  return `https://res.cloudinary.com/${trimmed}/`;
}

/** Delivery URL built server-side. Do not trust a client `secureUrl`. */
export function partnerLogoDeliveryUrl(input: {
  cloudName: string;
  version: number;
  publicId: string;
  format: string;
}): string {
  const cloudName = input.cloudName.trim();
  const publicId = input.publicId.replace(/^\/+/, "");
  const format = normalizeLogoFormat(input.format);
  return `https://res.cloudinary.com/${cloudName}/image/upload/v${input.version}/${publicId}.${format}`;
}

export function isAllowedPartnerLogoUrl(
  url: string,
  cloudName: string | undefined | null,
): boolean {
  const prefix = configuredCloudinaryDeliveryPrefix(cloudName);
  if (!prefix) return false;
  return url.startsWith(prefix) && url.length > prefix.length;
}

export function parseWebsiteUrl(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") {
    throw new Error("URL sito non valido.");
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > WEBSITE_URL_MAX_LENGTH) {
    throw new Error("L'URL del sito può avere al massimo 300 caratteri.");
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("URL sito non valido.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("L'URL del sito deve usare https.");
  }
  if (!parsed.hostname) {
    throw new Error("L'URL del sito deve avere un host.");
  }
  return parsed.toString();
}
