import { NextResponse } from "next/server";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { deleteFantaRewardRule } from "@/features/rewards/server";
import { createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId(request);
  try {
    const principal = await requireCapability(CAPABILITY.economyFantaReward);
    const { id } = await params;
    await deleteFantaRewardRule(principal.userId, id);
    return NextResponse.json({ success: true, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
