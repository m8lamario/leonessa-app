import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { isSandboxMode } from "@/lib/sandbox";
import { AppError } from "@/utils/errors";

export async function guardAdminSandbox() {
  try {
    await requireCapability(CAPABILITY.fantaSandbox);
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    throw error;
  }

  if (!isSandboxMode()) {
    return NextResponse.json(
      { message: "Sandbox mode is disabled. Set APP_SANDBOX_MODE=true." },
      { status: 403 },
    );
  }

  return null;
}
