import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { getPlacementResource, unpublishPlacement } from "@/features/sponsors/server";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const principal = await requireCapability(CAPABILITY.partnerManage);
    const { id } = await context.params;
    await getPlacementResource(id);
    const placement = await unpublishPlacement({ actorId: principal.userId, id });
    return NextResponse.json({ placement, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
