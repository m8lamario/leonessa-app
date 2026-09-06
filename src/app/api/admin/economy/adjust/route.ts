import { NextResponse } from "next/server";
import { requireRole } from "@/features/auth/server/guards";
import { applyAdminAdjustment, searchUsersForAdjustment } from "@/features/rewards/server";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireRole("ADMIN");
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? "";
    const users = await searchUsersForAdjustment(q);
    return NextResponse.json({ users });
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
    const adjustment = await applyAdminAdjustment({
      actorId: admin.id,
      userId: body.userId,
      xpDelta: Number(body.xpDelta ?? 0),
      lpDelta: Number(body.lpDelta ?? 0),
      reason: body.reason,
    });
    return NextResponse.json({ adjustment });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Errore correzione";
    return NextResponse.json({ message }, { status: 400 });
  }
}
