import { NextResponse } from "next/server";

import { requireUser } from "@/features/auth/server/guards";
import { listAccountContexts } from "@/features/auth/server/context-service";
import { createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = createRequestId(request);
  try {
    const user = await requireUser();
    const data = await listAccountContexts(user.id);
    return NextResponse.json({ data, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
