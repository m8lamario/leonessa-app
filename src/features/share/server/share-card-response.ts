import { ImageResponse } from "next/og";
import type { ReactElement } from "react";

export const SHARE_CARD_SIZE = { width: 1200, height: 630 } as const;

async function enableOgSvgRasterizer() {
  try {
    const { default: sharp } = await import("sharp");
    sharp.unblock({ operation: ["VipsForeignLoadSvg"] });
  } catch {
    // next/og ricade su resvg se sharp non è disponibile
  }
}

export async function createShareCardImageResponse(
  element: ReactElement,
  headers?: Record<string, string>,
) {
  await enableOgSvgRasterizer();
  return new ImageResponse(element, {
    ...SHARE_CARD_SIZE,
    headers,
  });
}
