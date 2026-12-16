const HIDDEN_AWARD_STATUSES = new Set(["EMPTY", "MISSING", "NONE", "SKIPPED"]);

/** Credit on MVP / week surfaces whenever the panel is shown, never on empty states. */
export function shouldShowSponsorCredit(
  status: string,
  options?: { hasWinner?: boolean },
): boolean {
  if (HIDDEN_AWARD_STATUSES.has(status)) return false;
  if (status === "CLOSED") return Boolean(options?.hasWinner);
  return status === "OPEN" || status === "AWAITING_ADMIN";
}
