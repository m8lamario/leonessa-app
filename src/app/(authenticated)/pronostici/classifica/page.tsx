import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { isOnboardingComplete, requireUserForPage } from "@/features/auth/server/guards";
import { PredictionsLeaderboard } from "@/features/predictions/components/predictions-leaderboard";
import {
  getPredictionLeaderboard,
  parseLeaderboardScope,
} from "@/features/predictions/server/leaderboard-service";
import { AppError } from "@/utils/errors";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Classifica pronostici | Leonessa",
};

export default async function PronosticiClassificaRoute({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const user = await requireUserForPage();
  if (!isOnboardingComplete(user)) redirect("/onboarding");
  const params = await searchParams;
  let scope: "general" | "school" | "friends" = "general";
  try {
    scope = parseLeaderboardScope(params.scope ?? "general");
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
  }
  const data = await getPredictionLeaderboard({ userId: user.id, scope });
  return <PredictionsLeaderboard data={data} />;
}
