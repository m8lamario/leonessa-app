import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/features/auth/server/guards";
import {
  getNotificationPreferences,
  upsertNotificationPreferences,
} from "@/features/notifications/server/preference-service";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

const preferenceSchema = z
  .object({
    pushKickoff: z.boolean().optional(),
    pushGoals: z.boolean().optional(),
    pushResults: z.boolean().optional(),
    pushMarket: z.boolean().optional(),
    pushDeadlines: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((entry) => typeof entry === "boolean"), {
    message: "Nessuna preferenza da aggiornare.",
  });

function toErrorResponse(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
  }
  throw error;
}

export async function GET() {
  try {
    const user = await requireUser();
    const preferences = await getNotificationPreferences(user.id);
    return NextResponse.json({ result: preferences });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireUser();
    const payload: unknown = await request.json().catch(() => null);
    const parsed = preferenceSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json(
        { code: "BAD_REQUEST", message: "Preferenze non valide." },
        { status: 400 },
      );
    }
    const result = await upsertNotificationPreferences(user.id, parsed.data);
    return NextResponse.json({ result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
