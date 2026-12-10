import { NextResponse } from "next/server";

import { runFanTick } from "@/features/notifications/server/fan-tick";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";
/** Vercel Pro: headroom for ESL TTFB (~15s) plus the rest of the fan tick. */
export const maxDuration = 60;

function cronUnauthorized() {
  return NextResponse.json({ code: "UNAUTHORIZED", message: "Cron non autorizzato." }, { status: 401 });
}

/** Vercel Cron calls this route with GET and `Authorization: Bearer <CRON_SECRET>`. */
export async function GET(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return cronUnauthorized();
  }

  try {
    const result = await runFanTick();
    return NextResponse.json({ result });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { code: error.code, message: error.message },
        { status: error.status },
      );
    }
    throw error;
  }
}
