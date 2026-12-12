import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requirePrincipal, requireScopedWrite } from "@/features/auth/server/guards";
import { linkPlaceholderToUser, resolveRepresentativeTeam } from "@/features/team/server/roster-service";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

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
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
    }
    const body = bodySchema.parse(payload);
    const result = await linkPlaceholderToUser({
      principal,
      memberId,
      email: body.email,
      requestId,
    });
    return NextResponse.json({ ...result, requestId });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { code: "BAD_REQUEST", message: "Indirizzo email non valido.", requestId },
        { status: 400 },
      );
    }
    return jsonError(error, requestId);
  }
}
