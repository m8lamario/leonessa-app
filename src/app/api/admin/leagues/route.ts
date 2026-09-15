import { NextResponse } from "next/server";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { createLeague, listAdminLeagues } from "@/features/leagues/server";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireCapability(CAPABILITY.sponsorInitiative);
    const leagues = await listAdminLeagues();
    return NextResponse.json({ leagues });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Errore interno del server";
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const principal = await requireCapability(CAPABILITY.sponsorInitiative);
    const body = await request.json();
    const league = await createLeague(principal.userId, body);
    return NextResponse.json({ league });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Errore creazione lega";
    return NextResponse.json({ message }, { status: 400 });
  }
}
