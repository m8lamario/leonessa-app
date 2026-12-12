import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireScopedWrite } from "@/features/auth/server/guards";
import { LEONESSA_CUP_CANONICAL_SLUG } from "@/features/cup/lib/competition-identifiers";
import { listStaffMatches } from "@/features/matches/server/official-mutation-service";
import { prisma } from "@/lib/prisma";
import { createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = createRequestId(request);
  try {
    const competition = await prisma.competition.findFirst({
      where: { slug: LEONESSA_CUP_CANONICAL_SLUG, deletedAt: null },
      select: { id: true },
    });
    if (!competition) {
      return NextResponse.json({ matches: [], requestId });
    }
    const principal = await requireScopedWrite(CAPABILITY.matchOfficialUpdate, {
      competitionId: competition.id,
    });
    const matches = await listStaffMatches(principal);
    return NextResponse.json({ matches, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
