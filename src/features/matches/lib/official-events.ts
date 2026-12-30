import type { MatchEventSource, MatchManagedBy, Prisma } from "@prisma/client";

export type OfficialEventsMatch = {
  managedBy: MatchManagedBy;
};

/**
 * Unique filter for official MatchEvent reads.
 * Drops voided rows and, when the match is staff-managed, leftover ESL events.
 */
export function officialMatchEventsWhere(
  match?: OfficialEventsMatch | null,
): Prisma.MatchEventWhereInput {
  if (match?.managedBy === "STAFF") {
    return { voidedAt: null, source: { not: "ESL" satisfies MatchEventSource } };
  }
  if (match?.managedBy === "LCS") {
    return { voidedAt: null, source: "LCS" satisfies MatchEventSource };
  }
  if (match?.managedBy === "ESL") {
    return { voidedAt: null };
  }
  return {
    voidedAt: null,
    NOT: {
      OR: [
        { AND: [{ source: "ESL" }, { match: { managedBy: "STAFF" } }] },
        { AND: [{ source: { not: "LCS" } }, { match: { managedBy: "LCS" } }] },
      ],
    },
  };
}
