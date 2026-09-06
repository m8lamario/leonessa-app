import { NextResponse } from "next/server";

import { requireUser } from "@/features/auth/server/guards";
import { getUnreadRewardEvents, markRewardEventsRead } from "@/features/rewards/server";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const events = await getUnreadRewardEvents(user.id);
    return NextResponse.json({
      events: events.map((event) => ({
        ...event,
        createdAt: event.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    }
    throw error;
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return NextResponse.json({ code: "BAD_REQUEST", message: "JSON non valido." }, { status: 400 });
    }

    const ids = Array.isArray((payload as { ids?: unknown }).ids)
      ? (payload as { ids: unknown[] }).ids.filter((id): id is string => typeof id === "string" && id.length > 0)
      : [];

    const result = await markRewardEventsRead(user.id, ids);
    return NextResponse.json({ result });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    }
    throw error;
  }
}
