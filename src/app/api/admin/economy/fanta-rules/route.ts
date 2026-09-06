import { NextResponse } from "next/server";
import { requireRole } from "@/features/auth/server/guards";
import { getFantaRewardRules, upsertFantaRewardRule } from "@/features/rewards/server";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireRole("ADMIN");
    const rules = await getFantaRewardRules();
    return NextResponse.json({ rules });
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
    const rule = await upsertFantaRewardRule(admin.id, {
      id: body.id,
      key: body.key,
      title: body.title,
      description: body.description,
      scope: body.scope,
      placement: body.placement !== undefined && body.placement !== "" ? Number(body.placement) : null,
      topN: body.topN !== undefined && body.topN !== "" ? Number(body.topN) : null,
      rewardXp: Number(body.rewardXp ?? 0),
      rewardLp: Number(body.rewardLp ?? 0),
      enabled: body.enabled ?? false,
    });
    return NextResponse.json({ rule });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Errore salvataggio regola";
    return NextResponse.json({ message }, { status: 400 });
  }
}
