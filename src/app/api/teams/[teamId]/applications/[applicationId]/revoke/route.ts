import { NextResponse } from "next/server";

import { requireScopedWrite } from "@/features/auth/server/guards";
import { prisma } from "@/lib/prisma";
import { loadTeamForReview, revokePlayerVerification } from "@/features/team/server/verification-service";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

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

    const application = await prisma.teamApplication.findFirst({
      where: { id: applicationId, teamId },
      select: { userId: true, kind: true },
    });
    const member = application
      ? await prisma.teamMember.findUnique({
          where: { teamId_userId: { teamId, userId: application.userId } },
          select: { id: true },
        })
      : await prisma.teamMember.findFirst({
          where: { id: applicationId, teamId },
          select: { id: true },
        });
    if (!member) {
      throw new AppError("NOT_FOUND", "Giocatore non trovato.", 404);
    }

    const result = await revokePlayerVerification({
      principal,
      teamId,
      teamMemberId: member.id,
      requestId,
    });
    return NextResponse.json({ result, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
