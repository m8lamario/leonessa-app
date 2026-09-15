import { NextResponse } from "next/server";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { getEconomyOverview } from "@/features/rewards/server";
import { createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = createRequestId(request);
  try {
    await requireCapability(CAPABILITY.economyOverview);
    const overview = await getEconomyOverview();
    return NextResponse.json({ overview, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
