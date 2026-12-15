export const SPONSOR_LOGO_MAX_BYTES = 1 * 1024 * 1024;
export const SPONSOR_LOGO_MAX_EDGE = 1600;
export const SPONSOR_LOGO_ALLOWED_FORMATS = ["png", "jpg", "jpeg", "webp"] as const;
export const SPONSOR_LOGO_ACCEPT = "image/png,image/jpeg,image/webp";
export const SPONSOR_LOGO_TRANSFORMATION = "c_limit,w_1600,h_1600";
export const SPONSOR_LOGO_ALLOWED_FORMATS_PARAM = "png,jpg,webp";

export function normalizeLogoFormat(format: string): string {
  const lower = format.trim().toLowerCase().replace(/^\./, "");
  if (lower === "jpeg") return "jpg";
  return lower;
}

export function isAllowedLogoFormat(format: string): boolean {
  const normalized = normalizeLogoFormat(format);
  return normalized === "png" || normalized === "jpg" || normalized === "webp";
}

export function isAllowedLogoMime(mime: string): boolean {
  const lower = mime.trim().toLowerCase();
  return lower === "image/png" || lower === "image/jpeg" || lower === "image/webp";
}

export function logoConstraintError(input: {
  bytes: number;
  format: string;
  width?: number;
  height?: number;
}): string | null {
  if (!isAllowedLogoFormat(input.format)) {
    return "Formato non ammesso. Usa png, jpg o webp.";
  }
  if (!Number.isFinite(input.bytes) || input.bytes <= 0 || input.bytes > SPONSOR_LOGO_MAX_BYTES) {
    return "Il logo supera 1 MB.";
  }
  if (
    input.width != null &&
    input.height != null &&
    (input.width > SPONSOR_LOGO_MAX_EDGE || input.height > SPONSOR_LOGO_MAX_EDGE)
  ) {
    return "Il lato lungo del logo può essere al massimo 1600 px.";
  }
  return null;
}
