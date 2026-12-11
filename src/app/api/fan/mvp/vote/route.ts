import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/features/auth/server/guards";
import { voteMatchMvp } from "@/features/fan/server";
import { AppError } from "@/utils/errors";
import { assertSameOrigin } from "@/utils/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  matchId: z.string().min(1),
  playerId: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
    }
    const body = bodySchema.parse(payload);
    const result = await voteMatchMvp({
      user: { id: user.id, email: user.email, emailVerified: user.emailVerified },
      matchId: body.matchId,
      playerId: body.playerId,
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
