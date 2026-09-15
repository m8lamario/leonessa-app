import { NextResponse } from "next/server";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { getEconomyLevels, upsertEconomyLevel } from "@/features/rewards/server";
import { createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = createRequestId(request);
  try {
    await requireCapability(CAPABILITY.economyLevel);
    const levels = await getEconomyLevels();
    return NextResponse.json({ levels, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId(request);
  try {
    const principal = await requireCapability(CAPABILITY.economyLevel);
    const body = await request.json();
    const level = await upsertEconomyLevel(principal.userId, {
      id: body.id,
      level: Number(body.level),
      xpRequired: Number(body.xpRequired),
      name: body.name,
      badgeId: body.badgeId ?? null,
      active: body.active ?? true,
      sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : undefined,
    });
    return NextResponse.json({ level, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
