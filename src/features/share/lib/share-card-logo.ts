import { isAllowedPartnerLogoUrl } from "@/features/sponsors/lib/urls";

export const SHARE_CARD_LOGO_FETCH_TIMEOUT_MS = 1500;
export const SHARE_CARD_LOGO_FETCH_MAX_BYTES = 512 * 1024;

const IMAGE_CONTENT_TYPE = /^image\/(png|jpe?g|webp|gif|svg\+xml)(?:;.*)?$/i;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function configuredCloudName(explicit?: string | null): string | null {
  return explicit?.trim() || null;
}

function isRedirectOrFailedResponse(response: Response): boolean {
  if (response.type === "opaqueredirect") return true;
  if (response.status >= 300 && response.status < 400) return true;
  return !response.ok;
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === "AbortError") ||
    (typeof error === "object" && error !== null && "name" in error && error.name === "AbortError")
  );
}

function mimeFromContentType(contentType: string): string | null {
  const mime = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!IMAGE_CONTENT_TYPE.test(contentType)) return null;
  return mime || null;
}

/**
 * Fetch an allowlisted partner logo as a data URL for ImageResponse.
 * Any failure (timeout, redirect, non-ok, wrong type, too large, off-allowlist)
 * returns null so the card can fall back to name-only. Never throws. Does not
 * follow HTTP redirects.
 */
export async function fetchShareCardSponsorLogoDataUrl(
  logoUrl: string | null | undefined,
  options?: {
    cloudName?: string | null;
    fetch?: FetchLike;
    timeoutMs?: number;
    maxBytes?: number;
  },
): Promise<string | null> {
  if (!logoUrl) return null;
  const cloudName = configuredCloudName(options?.cloudName ?? null);
  if (!isAllowedPartnerLogoUrl(logoUrl, cloudName)) return null;

  const timeoutMs = options?.timeoutMs ?? SHARE_CARD_LOGO_FETCH_TIMEOUT_MS;
  const maxBytes = options?.maxBytes ?? SHARE_CARD_LOGO_FETCH_MAX_BYTES;
  const fetchImpl = options?.fetch ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(logoUrl, {
      method: "GET",
      signal: controller.signal,
      redirect: "manual",
    });
    if (isRedirectOrFailedResponse(response)) return null;
    if (response.url && !isAllowedPartnerLogoUrl(response.url, cloudName)) return null;

    const contentType = response.headers.get("content-type") ?? "";
    const mime = mimeFromContentType(contentType);
    if (!mime) return null;

    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) return null;

    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > maxBytes) return null;

    return `data:${mime};base64,${bytes.toString("base64")}`;
  } catch (error) {
    if (isAbortError(error)) return null;
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function shareCardSponsorLogoSrc(logoUrl: string | null | undefined): string | null {
  if (!logoUrl) return null;
  if (logoUrl.startsWith("data:image/")) return logoUrl;
  return null;
}
