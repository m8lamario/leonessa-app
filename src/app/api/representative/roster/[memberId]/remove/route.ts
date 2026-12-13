import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requirePrincipal, requireScopedWrite } from "@/features/auth/server/guards";
import { removeRosterMember, resolveRepresentativeTeam } from "@/features/team/server/roster-service";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ memberId: string }> }) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const principal = await requirePrincipal();
    const { team } = await resolveRepresentativeTeam(principal);
    await requireScopedWrite(CAPABILITY.teamRosterManage, {
      schoolId: team.schoolId,
      competitionId: team.competitionId,
    });
    const { memberId } = await context.params;
    const result = await removeRosterMember({ principal, memberId, requestId });
    return NextResponse.json({ ...result, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
