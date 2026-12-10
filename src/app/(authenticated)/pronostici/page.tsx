import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { isOnboardingComplete, requireUserForPage } from "@/features/auth/server/guards";
import { PredictionsPage } from "@/features/predictions/components/predictions-page";
import { getPredictionsPageData } from "@/features/predictions/server/prediction-page-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pronostici | Leonessa",
};

export default async function PronosticiRoute() {
  const user = await requireUserForPage();
  if (!isOnboardingComplete(user)) redirect("/onboarding");
  const data = await getPredictionsPageData(user.id);
  return <PredictionsPage data={data} userId={user.id} />;
}
