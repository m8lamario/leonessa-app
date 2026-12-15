import { createHash, timingSafeEqual } from "node:crypto";

export type CloudinarySignable = Record<string, string | number | boolean>;

/**
 * Cloudinary signed-upload / Admin API signature (SHA-1).
 * Sort parameters alphabetically as `key=value` joined by `&`, then append the
 * API secret with no separator. `file`, `cloud_name`, `resource_type`, and
 * `api_key` are never part of the string to sign.
 * @see https://cloudinary.com/documentation/authentication_signatures
 */
export function signCloudinaryParams(params: CloudinarySignable, apiSecret: string): string {
  const serialized = Object.keys(params)
    .filter((key) => {
      const value = params[key];
      return value !== undefined && value !== null && value !== "";
    })
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(`${serialized}${apiSecret}`).digest("hex");
}

/**
 * Verifies the `signature` Cloudinary returns on upload.
 * String to sign: `public_id=<id>&version=<version>` + API secret.
 * @see https://cloudinary.com/documentation/response_signatures
 */
export function cloudinaryResponseSignature(input: {
  publicId: string;
  version: string | number;
  apiSecret: string;
}): string {
  return signCloudinaryParams(
    { public_id: input.publicId, version: String(input.version) },
    input.apiSecret,
  );
}

export function verifyCloudinaryResponseSignature(input: {
  publicId: string;
  version: string | number;
  signature: string;
  apiSecret: string;
}): boolean {
  const expected = cloudinaryResponseSignature(input);
  return timingSafeEqualHex(expected, input.signature.trim().toLowerCase());
}

function timingSafeEqualHex(expected: string, actual: string): boolean {
  try {
    const left = Buffer.from(expected, "hex");
    const right = Buffer.from(actual, "hex");
    if (left.length === 0 || left.length !== right.length) return false;
    return timingSafeEqual(left, right);
  } catch {
    return false;
  }
}

export function goalClipFolder(weekKey: string): string {
  return `leonessa/goals/${weekKey}`;
}

export function publicIdInFolder(weekKey: string, publicId: string): boolean {
  const prefix = `${goalClipFolder(weekKey)}/`;
  return publicId.startsWith(prefix) && publicId.length > prefix.length && !publicId.includes("..");
}

export function cloudinaryVideoUploadUrl(cloudName: string): string {
  return `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`;
}

export function cloudinaryVideoDestroyUrl(cloudName: string): string {
  return `https://api.cloudinary.com/v1_1/${cloudName}/video/destroy`;
}

export function cloudinaryImageUploadUrl(cloudName: string): string {
  return `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;
}

export function cloudinaryImageDestroyUrl(cloudName: string): string {
  return `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`;
}

export function sponsorLogoFolder(partnerId: string): string {
  return `leonessa/sponsors/${partnerId}`;
}

export function publicIdInSponsorFolder(partnerId: string, publicId: string): boolean {
  const prefix = `${sponsorLogoFolder(partnerId)}/`;
  return publicId.startsWith(prefix) && publicId.length > prefix.length && !publicId.includes("..");
}

export function cloudinaryPosterUrl(cloudName: string, publicId: string): string {
  const trimmed = publicId.replace(/^\/+/, "").replace(/\.+$/, "");
  return `https://res.cloudinary.com/${cloudName}/video/upload/so_0/${trimmed}.jpg`;
}
