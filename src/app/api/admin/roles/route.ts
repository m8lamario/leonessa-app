import { NextResponse } from "next/server";
import { z } from "zod";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireAnyCapability } from "@/features/auth/server/guards";
import { assignScopedRole } from "@/features/auth/server/role-assignment-service";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

const assignSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["ORGANIZER", "STAFF", "SCHOOL_REP", "ADMIN"]),
  competitionId: z.string().min(1).nullable().optional(),
  schoolId: z.string().min(1).nullable().optional(),
});

export async function POST(request: Request) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const principal = await requireAnyCapability([
      CAPABILITY.roleAssignmentManage,
      CAPABILITY.roleAssignmentScoped,
    ]);
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("BAD_REQUEST", "JSON non valido.", 400);
    }
    const body = assignSchema.parse(payload);
    const assignment = await assignScopedRole({
      principal,
      userId: body.userId,
      role: body.role,
      competitionId: body.competitionId ?? null,
      schoolId: body.schoolId ?? null,
      requestId,
    });
    return NextResponse.json({ assignment, requestId });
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
