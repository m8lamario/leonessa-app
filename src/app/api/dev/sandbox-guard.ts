import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { isSandboxMode } from "@/lib/sandbox";

export async function guardAdminSandbox() {
  if (!isSandboxMode()) {
    return NextResponse.json(
      { message: "Sandbox mode is disabled. Set APP_SANDBOX_MODE=true." },
      { status: 403 },
    );
  }

  try {
    await requireCapability(CAPABILITY.fantaSandbox);
    return null;
  } catch {
    return NextResponse.json({ message: "Permessi insufficienti." }, { status: 403 });
  }
}
