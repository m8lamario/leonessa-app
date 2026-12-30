import { NextResponse } from "next/server";

import { handleLcsWebhookRequest } from "@/features/lcs/server/webhook-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const result = await handleLcsWebhookRequest(request);
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
