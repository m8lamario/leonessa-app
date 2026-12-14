import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireScopedWrite } from "@/features/auth/server/guards";
import { getOfficialMatchSnapshot } from "@/features/matches/server/official-mutation-service";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";
import { createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ matchId: string }> }) {
  const requestId = createRequestId(request);
  try {
    const { matchId } = await context.params;
    const match = await prisma.match.findFirst({
      where: { id: matchId, deletedAt: null },
      select: { competitionId: true },
    });
    if (!match) {
      throw new AppError("NOT_FOUND", "Partita non trovata.", 404);
    }
    const principal = await requireScopedWrite(CAPABILITY.matchOfficialUpdate, {
      competitionId: match.competitionId,
    });
    const snapshot = await getOfficialMatchSnapshot(principal, matchId);
    return NextResponse.json({ match: snapshot, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
