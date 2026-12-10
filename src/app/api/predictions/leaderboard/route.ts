import { NextResponse } from "next/server";

import { requireUser } from "@/features/auth/server/guards";
import {
  getPredictionLeaderboard,
  parseLeaderboardScope,
} from "@/features/predictions/server/leaderboard-service";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const scope = parseLeaderboardScope(url.searchParams.get("scope") ?? "general");
    const leaderboard = await getPredictionLeaderboard({
      userId: user.id,
      scope,
      page: url.searchParams.get("page"),
      limit: url.searchParams.get("limit"),
    });
    return NextResponse.json(leaderboard);
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: error.status });
    }
    throw error;
  }
}
