import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/features/auth/server/guards";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

const teamApplicationSchema = z.object({
  kind: z.enum(["PLAYER", "STAFF"]),
});

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ teamId: string }> }) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { teamId } = await params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "Richiesta non valida.", 400);
    }

    const parsedBody = teamApplicationSchema.safeParse(body);
    if (!parsedBody.success) {
      throw new AppError("BAD_REQUEST", "Tipo candidatura non valido.", 400);
    }

    const team = await prisma.team.findFirst({
      where: { id: teamId, deletedAt: null },
      select: { id: true, schoolId: true },
    });

    if (!team) {
      throw new AppError("NOT_FOUND", "Squadra non trovata.", 404);
    }

    if (user.schoolId !== team.schoolId) {
      throw new AppError("FORBIDDEN", "Puoi candidarti solo per la squadra della tua scuola.", 403);
    }

    const existing = await prisma.teamApplication.findUnique({
      where: {
        teamId_userId_kind: {
          teamId: team.id,
          userId: user.id,
          kind: parsedBody.data.kind,
        },
      },
      select: { id: true, kind: true, status: true },
    });

    const application = existing
      ? existing.status === "REJECTED"
        ? await prisma.teamApplication.update({
            where: { id: existing.id },
            data: { status: "PENDING", reviewedAt: null, reviewedById: null },
            select: { kind: true, status: true },
          })
        : existing
      : await prisma.teamApplication.create({
          data: {
            teamId: team.id,
            userId: user.id,
            kind: parsedBody.data.kind,
          },
          select: { kind: true, status: true },
        });

    return NextResponse.json({
      application: {
        kind: application.kind === "PLAYER" ? "player" : "staff",
        status: application.status.toLowerCase(),
      },
      requestId,
    });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
