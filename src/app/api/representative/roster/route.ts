import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requirePrincipal, requireScopedWrite } from "@/features/auth/server/guards";
import {
  addPlaceholderPlayer,
  getRepresentativeRoster,
  resolveRepresentativeTeam,
} from "@/features/team/server/roster-service";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

const addSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  jerseyNumber: z.number().int().min(1).max(99).nullable().optional(),
});

export async function GET(request: Request) {
  const requestId = createRequestId(request);
  try {
    const principal = await requirePrincipal();
    const { team } = await resolveRepresentativeTeam(principal);
    await requireScopedWrite(CAPABILITY.teamRosterManage, {
      schoolId: team.schoolId,
      competitionId: team.competitionId,
    });
    const roster = await getRepresentativeRoster(principal);
    return NextResponse.json({ roster, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const principal = await requirePrincipal();
    const { team } = await resolveRepresentativeTeam(principal);
    await requireScopedWrite(CAPABILITY.teamRosterManage, {
      schoolId: team.schoolId,
      competitionId: team.competitionId,
    });
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
    }
    const body = addSchema.parse(payload);
    const result = await addPlaceholderPlayer({
      principal,
      firstName: body.firstName,
      lastName: body.lastName,
      jerseyNumber: body.jerseyNumber,
      requestId,
    });
    return NextResponse.json({ ...result, requestId });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { code: "BAD_REQUEST", message: "Nome e cognome sono obbligatori.", requestId },
        { status: 400 },
      );
    }
    return jsonError(error, requestId);
  }
}
