import { NextResponse } from "next/server";

import { requireUser } from "@/features/auth/server/guards";
import { switchAccountContext } from "@/features/auth/server/context-service";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    const data = await switchAccountContext(user.id, body);
    return NextResponse.json({ data, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
