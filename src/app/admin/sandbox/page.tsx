import { notFound, redirect } from "next/navigation";

import { CAPABILITY } from "@/features/auth/lib/route-capabilities";
import { isOnboardingComplete, requireCapabilityForPage } from "@/features/auth/server/guards";
import { isSandboxMode } from "@/lib/sandbox";
import { SandboxPanel } from "@/features/sandbox";

export const dynamic = "force-dynamic";

export default async function AdminSandboxPage() {
  if (!isSandboxMode()) {
    notFound();
  }

  const principal = await requireCapabilityForPage(CAPABILITY.fantaSandbox);
  if (!isOnboardingComplete(principal.user)) {
    redirect("/onboarding");
  }

  return <SandboxPanel />;
}
