import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireScopedWrite } from "@/features/auth/server/guards";
import { GOAL_MINUTE_MAX, GOAL_MINUTE_MIN } from "@/features/matches/lib/goal-minute";
import {
  OfficialVersionConflictError,
  applyOfficialMutation,
  type OfficialMutationKind,
} from "@/features/matches/server/official-mutation-service";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    clientMutationId: z.string().uuid(),
    expectedVersion: z.number().int().min(0),
    kind: z.enum(["TAKEOVER", "START", "GOAL", "OWN_GOAL", "VOID_EVENT", "FINISH", "REOPEN"]),
    teamSide: z.enum(["HOME", "AWAY"]).optional(),
    playerId: z.string().min(1).nullable().optional(),
    minute: z.number().int().min(GOAL_MINUTE_MIN).max(GOAL_MINUTE_MAX).optional(),
    eventId: z.string().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    if ((value.kind === "GOAL" || value.kind === "OWN_GOAL") && value.minute === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minute"],
        message: "Il minuto è obbligatorio.",
      });
    }
  });

function permissionForKind(kind: OfficialMutationKind) {
  if (kind === "GOAL" || kind === "OWN_GOAL" || kind === "VOID_EVENT") {
    return CAPABILITY.matchEventManage;
  }
  return CAPABILITY.matchOfficialUpdate;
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
    const body = bodySchema.parse(payload);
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
