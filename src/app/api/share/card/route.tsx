import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";

import { requireUser } from "@/features/auth/server/guards";
import {
  FantaShareImage,
  LevelShareImage,
  MatchShareImage,
} from "@/features/share/server/share-card-image";
import { getShareCardData, parseShareCardKind } from "@/features/share/server/share-card-service";
import type { ShareCardData } from "@/features/share/lib/share-card-domain";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SIZE = { width: 1200, height: 630 };

function renderShareCard(data: ShareCardData) {
  if (data.kind === "match") return <MatchShareImage data={data} />;
  if (data.kind === "fanta") return <FantaShareImage data={data} />;
  return <LevelShareImage data={data} />;
}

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

  return new ImageResponse(renderShareCard(data), {
    ...SIZE,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}
