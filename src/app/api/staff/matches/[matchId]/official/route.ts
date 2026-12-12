import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireScopedWrite } from "@/features/auth/server/guards";
import { STATE_MUTATION_KINDS } from "@/features/matches/lib/official-mutation-kinds";
import { officialMutationBodySchema } from "@/features/matches/lib/official-mutation-schema";
import {
  OfficialVersionConflictError,
  applyOfficialMutation,
  type OfficialMutationKind,
} from "@/features/matches/server/official-mutation-service";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

function permissionForKind(kind: OfficialMutationKind) {
  if (STATE_MUTATION_KINDS.has(kind)) {
    return CAPABILITY.matchOfficialUpdate;
  }
  return CAPABILITY.matchEventManage;
}

export async function POST(request: Request, context: { params: Promise<{ matchId: string }> }) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const { matchId } = await context.params;
    const match = await prisma.match.findFirst({
      where: { id: matchId, deletedAt: null },
      select: { competitionId: true },
    });
    if (!match) {
      throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
    }
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
    }
    const body = officialMutationBodySchema.parse(payload);
    const principal = await requireScopedWrite(permissionForKind(body.kind), {
      competitionId: match.competitionId,
    });
    const snapshot = await applyOfficialMutation({
      principal,
      matchId,
      clientMutationId: body.clientMutationId,
      expectedVersion: body.expectedVersion,
      kind: body.kind,
      teamSide: body.teamSide,
      playerId: body.playerId,
      assistPlayerId: body.assistPlayerId,
      minute: body.minute,
      eventId: body.eventId,
      requestId,
    });
    return NextResponse.json({ match: snapshot, requestId });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { code: "BAD_REQUEST", message: "Dati non validi.", requestId },
        { status: 400 },
      );
    }
    if (error instanceof OfficialVersionConflictError) {
      return NextResponse.json(
        { code: "CONFLICT", message: error.message, match: error.snapshot, requestId },
        { status: 409 },
      );
    }
    return jsonError(error, requestId);
  }
}
