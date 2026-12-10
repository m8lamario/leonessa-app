import { redirect } from "next/navigation";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapabilityForPage } from "@/features/auth/server/guards";
import { AdminFanPanel } from "@/features/fan/components/admin-fan-panel";
import { getAdminFanOverview, searchFanPlayers } from "@/features/fan/server/admin-fan-service";

export const dynamic = "force-dynamic";

export default async function AdminFanPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; weekKey?: string; matchId?: string }>;
}) {
  const user = await requireCapabilityForPage(CAPABILITY.contentPublish);
  if (!user) redirect("/login");

  const params = await searchParams;
  const [overview, players] = await Promise.all([
    getAdminFanOverview(),
    searchFanPlayers({ q: params.q, limit: 20 }),
  ]);

  return (
    <AdminFanPanel
      matches={overview.matches}
      players={players}
      query={params.q ?? ""}
      selectedMatchId={params.matchId ?? null}
      selectedWeekKey={params.weekKey ?? null}
      weeks={overview.weeks}
    />
  );
}
