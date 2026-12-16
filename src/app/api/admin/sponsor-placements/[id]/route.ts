import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import {
  getPlacementResource,
  softDeletePlacement,
  updatePlacementDraft,
} from "@/features/sponsors/server";
import { SPONSOR_PLACEMENT_SURFACES } from "@/features/sponsors/lib/surfaces";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

const draftSchema = z.object({
  partnerId: z.string().min(1),
  competitionId: z.string().min(1).nullable().optional(),
  surface: z.enum(SPONSOR_PLACEMENT_SURFACES),
  sortOrder: z.number().int().min(0).max(999).optional(),
  label: z.string().trim().max(40).optional(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const principal = await requireCapability(CAPABILITY.partnerManage);
    const { id } = await context.params;
    await getPlacementResource(id);
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
    }
    const body = draftSchema.parse(payload);
    const placement = await updatePlacementDraft({
      actorId: principal.userId,
      id,
      draft: body,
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

export async function DELETE(request: Request, context: RouteContext) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const principal = await requireCapability(CAPABILITY.partnerManage);
    const { id } = await context.params;
    await getPlacementResource(id);
    await softDeletePlacement({ actorId: principal.userId, id });
    return NextResponse.json({ ok: true, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
