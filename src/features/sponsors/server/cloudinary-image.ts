import "server-only";

import { logger } from "@/lib/logger";

import {
  cloudinaryImageDestroyUrl,
  signCloudinaryParams,
} from "@/features/fan/lib/cloudinary-sign";

export async function destroyCloudinaryImage(input: {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  publicId: string;
}): Promise<{ ok: boolean; status: number; body: string }> {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ public_id: input.publicId, timestamp }, input.apiSecret);
  const body = new URLSearchParams({
    public_id: input.publicId,
    timestamp: String(timestamp),
    api_key: input.apiKey,
    signature,
  });
  try {
    const response = await fetch(cloudinaryImageDestroyUrl(input.cloudName), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    const text = await response.text();
    if (!response.ok) {
      logger.warn(
        { status: response.status, publicId: input.publicId },
        "Cloudinary image destroy failed",
      );
    }
    return { ok: response.ok, status: response.status, body: text.slice(0, 500) };
  } catch (error) {
    logger.warn({ err: error, publicId: input.publicId }, "Cloudinary image destroy threw");
    return { ok: false, status: 0, body: error instanceof Error ? error.message : "network" };
  }
}
