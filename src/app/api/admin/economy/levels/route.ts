import { NextResponse } from "next/server";
import { requireRole } from "@/features/auth/server/guards";
import { getEconomyLevels, upsertEconomyLevel } from "@/features/rewards/server";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireRole("ADMIN");
    const levels = await getEconomyLevels();
    return NextResponse.json({ levels });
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
    const admin = await requireRole("ADMIN");
    const body = await request.json();
    const level = await upsertEconomyLevel(admin.id, {
      id: body.id,
      level: Number(body.level),
      xpRequired: Number(body.xpRequired),
      name: body.name,
      badgeId: body.badgeId ?? null,
      active: body.active ?? true,
      sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : undefined,
    });
    return NextResponse.json({ level });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Errore salvataggio livello";
    return NextResponse.json({ message }, { status: 400 });
  }
}
