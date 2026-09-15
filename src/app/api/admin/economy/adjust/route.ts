import { NextResponse } from "next/server";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { applyAdminAdjustment, searchUsersForAdjustment } from "@/features/rewards/server";
import { createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = createRequestId(request);
  try {
    await requireCapability(CAPABILITY.economyAdjust);
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? "";
    const users = await searchUsersForAdjustment(q);
    return NextResponse.json({ users, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId(request);
  try {
    const principal = await requireCapability(CAPABILITY.economyAdjust);
    const body = await request.json();
    const adjustment = await applyAdminAdjustment({
      actorId: principal.userId,
      userId: body.userId,
      xpDelta: Number(body.xpDelta ?? 0),
      lpDelta: Number(body.lpDelta ?? 0),
      reason: body.reason,
    });
    return NextResponse.json({ adjustment, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
