import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { savePartnerLogo } from "@/features/sponsors/server";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  publicId: z.string().min(1).max(255),
  version: z.number().int().positive(),
  signature: z.string().min(8).max(128),
  bytes: z.number().int().positive(),
  format: z.string().min(1).max(16),
  secureUrl: z.string().url().max(2000).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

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
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
    }
    const body = bodySchema.parse(payload);
    const saved = await savePartnerLogo({
      actorId: principal.userId,
      partnerId: partner.id,
      publicId: body.publicId,
      version: body.version,
      signature: body.signature,
      bytes: body.bytes,
      format: body.format,
      width: body.width,
      height: body.height,
    });
    return NextResponse.json({ partner: saved, requestId });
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
