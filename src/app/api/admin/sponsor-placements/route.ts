import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { createPlacementDraft, listAdminPlacements } from "@/features/sponsors/server";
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

export async function GET() {
  try {
    await requireCapability(CAPABILITY.partnerManage);
    const placements = await listAdminPlacements();
    return NextResponse.json({ placements });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    // Autorizza prima di leggere il body: un non admin riceve 401/403, mai 400.
    await requireCapability(CAPABILITY.partnerManage);
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
    }
    const body = draftSchema.parse(payload);
    const principal = await requireCapability(CAPABILITY.partnerManage, {
      partnerId: body.partnerId,
      ...(body.competitionId ? { competitionId: body.competitionId } : {}),
    });
    const placement = await createPlacementDraft({
      actorId: principal.userId,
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
