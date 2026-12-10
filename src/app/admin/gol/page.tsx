import { redirect } from "next/navigation";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { requireCapabilityForPage } from "@/features/auth/server/guards";
import { AdminGoalPanel } from "@/features/fan/components/admin-goal-panel";
import { getAdminGoalOverview } from "@/features/fan/server/goal-clip-service";

export const dynamic = "force-dynamic";

export default async function AdminGoalPage({
  searchParams,
}: {
  searchParams: Promise<{ weekKey?: string }>;
}) {
  const user = await requireCapabilityForPage(CAPABILITY.contentPublish);
  if (!user) redirect("/login");

  const params = await searchParams;
  const overview = await getAdminGoalOverview({ weekKey: params.weekKey });

  return (
    <AdminGoalPanel
      selectedWeekKey={overview.selectedWeekKey}
      uploadConfigured={overview.uploadConfigured}
      weeks={overview.weeks}
    />
  );
}
