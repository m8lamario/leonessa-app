"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { takeRouteStale } from "@/shared/lib/route-bust";

export function RouteCacheBust() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (takeRouteStale(pathname)) {
      router.refresh();
    }
  }, [pathname, router]);

  return null;
}
