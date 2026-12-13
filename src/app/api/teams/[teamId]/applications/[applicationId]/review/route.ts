import { NextResponse } from "next/server";
import { z } from "zod";

import { requireScopedWrite } from "@/features/auth/server/guards";
import { loadTeamForReview, reviewTeamApplication } from "@/features/team/server/verification-service";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

const reviewSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ teamId: string; applicationId: string }> },
) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const { teamId, applicationId } = await params;
    const team = await loadTeamForReview(teamId);
    const principal = await requireScopedWrite("team.application.review", {
      schoolId: team.schoolId,
      competitionId: team.competitionId,
    });
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
    }
    const body = reviewSchema.parse(payload);
    const result = await reviewTeamApplication({
      principal,
      teamId,
      applicationId,
      decision: body.decision,
      requestId,
    });
    return NextResponse.json({ result, requestId });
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
