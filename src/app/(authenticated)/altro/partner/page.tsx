import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PartnerPage } from "@/features/altro";
import { isOnboardingComplete, requireUserForPage } from "@/features/auth/server/guards";
import {
  listPublishedPartnerPage,
  resolveLeonessaCupCompetitionId,
} from "@/features/sponsors/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Partner | Leonessa",
};

export default async function AltroPartnerPage() {
  const user = await requireUserForPage();
  if (!isOnboardingComplete(user)) redirect("/onboarding");

  const competitionId = await resolveLeonessaCupCompetitionId();
  const partners = await listPublishedPartnerPage(competitionId ? { competitionId } : undefined);

  return <PartnerPage partners={partners} />;
}
