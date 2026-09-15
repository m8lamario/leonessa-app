import { NextResponse } from "next/server";
import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapability } from "@/features/auth/server/guards";
import { createRewardConfig, getAllRewardConfigs, updateRewardConfig } from "@/features/rewards/server";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireCapability(CAPABILITY.economySource);
    const [configs, history] = await Promise.all([
      getAllRewardConfigs(),
      prisma.economyConfigHistory.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          actor: {
            select: { id: true, name: true, surname: true, email: true },
          },
          config: {
            select: { key: true, title: true },
          },
        },
      }),
    ]);

    return NextResponse.json({ configs, history });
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
    const principal = await requireCapability(CAPABILITY.economySource);
    const body = await request.json();

    if (!body.key || typeof body.rewardLp !== "number") {
      return NextResponse.json({ message: "Dati non validi." }, { status: 400 });
    }

    const payload = {
      key: body.key,
      title: body.title,
      description: body.description,
      category: body.category,
      rewardXp: typeof body.rewardXp === "number" ? body.rewardXp : 0,
      rewardLp: body.rewardLp,
      enabled: body.enabled ?? true,
      maxPerUser: body.maxPerUser === "" || body.maxPerUser === null ? null : body.maxPerUser !== undefined ? Number(body.maxPerUser) : undefined,
      cooldownSeconds:
        body.cooldownSeconds === "" || body.cooldownSeconds === null
          ? null
          : body.cooldownSeconds !== undefined
            ? Number(body.cooldownSeconds)
            : undefined,
      startsAt: body.startsAt ? new Date(body.startsAt) : body.startsAt === null ? null : undefined,
      endsAt: body.endsAt ? new Date(body.endsAt) : body.endsAt === null ? null : undefined,
      reason: body.reason,
    };

    const updated = body.create
      ? await createRewardConfig(principal.userId, payload)
      : await updateRewardConfig(principal.userId, payload);

    return NextResponse.json({ config: updated });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Errore durante l'aggiornamento";
    return NextResponse.json({ message }, { status: 400 });
  }
}
