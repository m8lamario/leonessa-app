import type { Prisma } from "@prisma/client";

import { isLcsRosterS2SEnabled } from "./flags";

/** Flag off: identico a oggi (giocatori con utente non cancellato). Flag on: include i giocatori LCS senza account. */
export function activeFantasyPlayerWhere(): Prisma.TeamMemberWhereInput {
  const base: Prisma.TeamMemberWhereInput = { role: "PLAYER", leftAt: null };
  if (!isLcsRosterS2SEnabled()) {
    return { ...base, user: { deletedAt: null } };
  }
  return {
    ...base,
    erasedAt: null,
    OR: [{ externalPlayerId: { not: null } }, { user: { deletedAt: null } }],
  };
}
