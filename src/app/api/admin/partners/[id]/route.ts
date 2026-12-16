import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { updatePartner } from "@/features/leagues/server";
import { AppError } from "@/utils/errors";
import { assertSameOrigin, jsonError } from "@/utils/http";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const { id } = await params;
    await requireCapability(CAPABILITY.partnerManage, { partnerId: id });
    const body = await request.json();
    const partner = await updatePartner({ ...body, id });
    return NextResponse.json({ partner });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    return jsonError(error);
  }
}
