import { NextResponse } from "next/server";
import { z } from "zod";

import { completeFanOnboarding } from "@/features/auth/server/fan-onboarding-service";
import { requireUser } from "@/features/auth/server/guards";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

const fanOnboardingSchema = z.object({
  favoriteTeamId: z.union([z.string().uuid(), z.null()]).optional(),
  skipped: z.boolean().optional(),
});

function toErrorResponse(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
  }
  throw error;
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const payload: unknown = await request.json().catch(() => null);
    const parsed = fanOnboardingSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json(
        { code: "BAD_REQUEST", message: "Dati onboarding fan non validi." },
        { status: 400 },
      );
    }

    const result = await completeFanOnboarding(user.id, parsed.data);
    return NextResponse.json({ result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
