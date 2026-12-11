import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { registerGoalClip } from "@/features/fan/server/goal-clip-service";
import { AppError } from "@/utils/errors";
import { assertSameOrigin } from "@/utils/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  weekKey: z.string().regex(/^\d{4}-W\d{2}$/),
  publicId: z.string().min(1).max(255),
  version: z.number().int().positive(),
  signature: z.string().min(8).max(128),
  bytes: z.number().int().positive(),
  durationSeconds: z.number().positive(),
  format: z.string().min(1).max(16),
  secureUrl: z.string().url().max(2000),
  title: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().max(200).optional().nullable(),
  matchId: z.string().min(1).optional().nullable(),
  teamId: z.string().min(1).optional().nullable(),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const principal = await requireCapability(CAPABILITY.contentPublish);
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
    }
    const body = bodySchema.parse(payload);
    const result = await registerGoalClip({
      actorId: principal.userId,
      weekKey: body.weekKey,
      publicId: body.publicId,
      version: body.version,
      signature: body.signature,
      bytes: body.bytes,
      durationSeconds: body.durationSeconds,
      format: body.format,
      secureUrl: body.secureUrl,
      title: body.title,
      description: body.description,
      matchId: body.matchId,
      teamId: body.teamId,
    });
    return NextResponse.json({ result });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ code: "BAD_REQUEST", message: "Dati non validi." }, { status: 400 });
    }
    if (error instanceof AppError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    }
    throw error;
  }
}
