import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { getPlacementResource, publishPlacement } from "@/features/sponsors/server";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  confirmNameOnly: z.boolean().optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const principal = await requireCapability(CAPABILITY.partnerManage);
    const { id } = await context.params;
    await getPlacementResource(id);
    let payload: unknown = {};
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        payload = await request.json();
      } catch {
        throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
      }
    }
    const body = bodySchema.parse(payload);
    const placement = await publishPlacement({
      actorId: principal.userId,
      id,
      confirmNameOnly: body.confirmNameOnly,
    });
    return NextResponse.json({ placement, requestId });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { code: "BAD_REQUEST", message: "Dati non validi.", requestId },
        { status: 400 },
      );
    }
    return jsonError(error, requestId);
  }
}
