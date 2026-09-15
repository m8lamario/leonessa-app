import { NextResponse } from "next/server";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { createReward, getRewardsCatalog } from "@/features/rewards/server";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireCapability(CAPABILITY.rewardCatalogManage);
    const rewards = await getRewardsCatalog({ includeInactive: true });
    return NextResponse.json({ rewards });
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
    const principal = await requireCapability(CAPABILITY.rewardCatalogManage);
    const body = await request.json();

    const reward = await createReward(principal.userId, {
      name: body.name,
      description: body.description,
      category: body.category,
      costLp: body.costLp,
      imageUrl: body.imageUrl,
      stock: body.stock !== undefined && body.stock !== "" ? Number(body.stock) : null,
      active: body.active ?? true,
      conditions: body.conditions,
      maxPerUser: body.maxPerUser !== undefined && body.maxPerUser !== "" ? Number(body.maxPerUser) : null,
      displayOrder: body.displayOrder !== undefined ? Number(body.displayOrder) : 0,
      startsAt: body.startsAt ? new Date(body.startsAt) : null,
      endsAt: body.endsAt ? new Date(body.endsAt) : null,
    });

    return NextResponse.json({ reward });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Errore creazione premio";
    return NextResponse.json({ message }, { status: 400 });
  }
}
