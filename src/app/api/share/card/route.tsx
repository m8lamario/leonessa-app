import { NextResponse } from "next/server";

import { requireUser } from "@/features/auth/server/guards";
import { ShareCardImage } from "@/features/share/server/share-card-image";
import { createShareCardImageResponse } from "@/features/share/server/share-card-response";
import { getShareCardData, parseShareCardKind } from "@/features/share/server/share-card-service";
import type { ShareCardData } from "@/features/share/lib/share-card-domain";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  let data: ShareCardData;
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const kind = parseShareCardKind(url.searchParams.get("kind"));
    const id = url.searchParams.get("id") ?? "";
    data = await getShareCardData({ userId: user.id, kind, id });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    }
    throw error;
  }

  return createShareCardImageResponse(<ShareCardImage data={data} />, {
    "Cache-Control": "private, no-store",
  });
}
