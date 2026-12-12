import { signOut } from "next-auth/react";

import { clearOfficialQueues } from "@/features/matches/lib/official-queue";

export function signOutClearingOfficialQueue(callbackUrl = "/login") {
  clearOfficialQueues();
  return signOut({ callbackUrl });
}
