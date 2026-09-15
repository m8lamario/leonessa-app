import { NextResponse } from "next/server";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { getSandboxMatches } from "@/features/fanta/server";
export const dynamic = "force-dynamic";
export async function GET() {
  await requireCapability(CAPABILITY.fantaSandbox);
  return NextResponse.json({ matches: await getSandboxMatches() });
}
