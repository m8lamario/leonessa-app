import { NextResponse } from "next/server";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { resetSandboxMatchScenario } from "@/features/fanta/server";
import { AppError } from "@/utils/errors";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  try {
    await requireCapability(CAPABILITY.fantaSandbox);
    const { matchId } = await request.json();
    return NextResponse.json(await resetSandboxMatchScenario(matchId));
  } catch (error) {
    if (error instanceof AppError)
      return NextResponse.json({ message: error.message }, { status: error.status });
    throw error;
  }
}
