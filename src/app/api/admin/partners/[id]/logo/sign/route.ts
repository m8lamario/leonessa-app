import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { createPartnerLogoUploadSignature } from "@/features/sponsors/server";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const principal = await requireCapability(CAPABILITY.partnerManage);
    const { id } = await context.params;
    const partner = await prisma.partner.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!partner) {
      throw new AppError("NOT_FOUND", "Partner non trovato.", 404);
    }
    const result = await createPartnerLogoUploadSignature({
      actorId: principal.userId,
      partnerId: partner.id,
    });
    return NextResponse.json({ result, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
