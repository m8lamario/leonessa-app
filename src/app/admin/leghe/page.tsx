import { redirect } from "next/navigation";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapabilityForPage } from "@/features/auth/server/guards";
import { principalCan } from "@/features/auth/server/principal-service";
import { LeaguesControlCenter } from "@/features/leagues";
import { listAdminLeagues, listPartners } from "@/features/leagues/server";
import {
  defaultCompetitionId,
  listAdminCompetitions,
  listAdminPlacements,
  sponsorLogoUploadConfigured,
} from "@/features/sponsors/server";

export const dynamic = "force-dynamic";

export default async function LeaguesControlCenterPage() {
  const user = await requireCapabilityForPage(CAPABILITY.sponsorInitiative);
  if (!user) redirect("/login");

  const canManagePresence = principalCan(user, CAPABILITY.partnerManage);
  const [partners, leagues, placements, competitions, cupId] = await Promise.all([
    listPartners(),
    listAdminLeagues(),
    canManagePresence ? listAdminPlacements() : Promise.resolve([]),
    canManagePresence ? listAdminCompetitions() : Promise.resolve([]),
    canManagePresence ? defaultCompetitionId() : Promise.resolve(null),
  ]);

  return (
    <LeaguesControlCenter
      canManagePresence={canManagePresence}
      competitions={competitions}
      defaultCompetitionId={cupId}
      initialLeagues={leagues}
      initialPartners={partners}
      initialPlacements={placements}
      uploadConfigured={sponsorLogoUploadConfigured()}
    />
  );
}
