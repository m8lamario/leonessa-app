import { NextResponse } from "next/server";

import { requireUser } from "@/features/auth/server/guards";
import { claimDailyCheckIn } from "@/features/challenges/server";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await requireUser();
    const result = await claimDailyCheckIn({ userId: user.id });
    return NextResponse.json({ result });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    }
    throw error;
  }
}
