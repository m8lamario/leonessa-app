import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireAnyCapability } from "@/features/auth/server/guards";
import { searchUsersForRoleAssignment } from "@/features/auth/server/role-assignment-service";
import { createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = createRequestId(request);
  try {
    await requireAnyCapability([CAPABILITY.roleAssignmentManage, CAPABILITY.roleAssignmentScoped]);
    const { searchParams } = new URL(request.url);
    const users = await searchUsersForRoleAssignment(searchParams.get("q") ?? "");
    return NextResponse.json({ users, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
