import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { isLcsSportsSyncEnabled } from "@/features/lcs/lib/flags";
import { syncLcsSports } from "@/features/lcs/server/sync-service";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, createRequestId, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const requestId = createRequestId(request);
  try {
    assertSameOrigin(request);
    await requireCapability(CAPABILITY.systemSettings);
    if (!isLcsSportsSyncEnabled()) {
      throw new AppError("NOT_FOUND", "Sincronizzazione LCS non attiva.", 404);
    }
    const result = await syncLcsSports({ includeRoster: true });
    return NextResponse.json({ ...result, requestId });
  } catch (error) {
    return jsonError(error, requestId);
  }
}
