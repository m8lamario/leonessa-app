import { redirect } from "next/navigation";
import type { Route } from "next";

import { AdminHome } from "@/features/admin/components/admin-home";
import { requirePrincipalForPage } from "@/features/auth/server/guards";
import {
  controlCenterSectionLinks,
  firstControlCenterHref,
} from "@/shared/components/navigation/workspace-nav.config";

export const dynamic = "force-dynamic";

export default async function AdminIndexPage() {
  const principal = await requirePrincipalForPage();
  const granted = new Set<string>();
  for (const assignment of principal.assignments) {
    for (const permission of assignment.permissions) {
      granted.add(permission);
    }
  }
  const links = controlCenterSectionLinks(granted);
  if (links.length >= 2) {
    return <AdminHome links={links} />;
  }
  const href = firstControlCenterHref(granted);
  if (!href) {
    redirect("/dashboard");
  }
  if (href !== "/admin") {
    redirect(href as Route);
  }

  return <AdminHome links={links} />;
}
