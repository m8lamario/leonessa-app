import { redirect } from "next/navigation";
import type { Route } from "next";

import { requirePrincipalForPage } from "@/features/auth/server/guards";
import { firstControlCenterHref } from "@/shared/components/navigation/workspace-nav.config";

export const dynamic = "force-dynamic";

export default async function AdminIndexPage() {
  const principal = await requirePrincipalForPage();
  const granted = new Set<string>();
  for (const assignment of principal.assignments) {
    for (const permission of assignment.permissions) {
      granted.add(permission);
    }
  }
  const href = firstControlCenterHref(granted);
  if (!href) {
    redirect("/dashboard");
  }
  redirect(href as Route);
}
