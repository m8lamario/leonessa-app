import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { setMvpCandidates } from "@/features/fan/server/admin-fan-service";
import { AppError } from "@/utils/errors";
import { assertSameOrigin } from "@/utils/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  matchId: z.string().min(1),
  playerIds: z.array(z.string().min(1)).max(10),
  open: z.boolean(),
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
    const result = await setMvpCandidates({
      actorId: principal.userId,
      matchId: body.matchId,
      playerIds: body.playerIds,
      open: body.open,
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
