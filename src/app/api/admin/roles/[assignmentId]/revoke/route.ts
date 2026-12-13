import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireAnyCapability } from "@/features/auth/server/guards";
import { revokeRole } from "@/features/auth/server/role-assignment-service";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ assignmentId: string }> },
) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const principal = await requireAnyCapability([
      CAPABILITY.roleAssignmentManage,
      CAPABILITY.roleAssignmentScoped,
    ]);
    const { assignmentId } = await params;
    const result = await revokeRole({ principal, assignmentId, requestId });
    return NextResponse.json({ result, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
