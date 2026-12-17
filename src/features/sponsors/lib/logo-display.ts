/**
 * The partner name is always rendered by the parent (strip, credit, partner page).
 * The logo is decorative: hide it when missing or when the image fails to load.
 */
export function shouldShowPartnerLogoImage(
  logoUrl: string | null | undefined,
  imageFailed: boolean,
): logoUrl is string {
  return Boolean(logoUrl) && !imageFailed;
}
