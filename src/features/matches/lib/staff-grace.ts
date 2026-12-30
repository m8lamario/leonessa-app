import type { MatchManagedBy, Prisma } from "@prisma/client";

export const STAFF_GRACE_MS = 5 * 60 * 1000;

export function staffGraceCutoff(now = new Date()) {
  return new Date(now.getTime() - STAFF_GRACE_MS);
}

export function isStaffInsideGraceWindow(
  match: { managedBy: MatchManagedBy | string; finishedAt: Date | null },
  now = new Date(),
) {
  if (match.managedBy !== "STAFF" || !match.finishedAt) return false;
  return now.getTime() - match.finishedAt.getTime() < STAFF_GRACE_MS;
}

export function reopenSecondsLeft(
  match: { managedBy: MatchManagedBy | string; finishedAt: Date | null },
  now = new Date(),
) {
  if (!isStaffInsideGraceWindow(match, now) || !match.finishedAt) return 0;
  return Math.max(0, Math.ceil((STAFF_GRACE_MS - (now.getTime() - match.finishedAt.getTime())) / 1000));
}

/** ESL always; STAFF only after the 5-minute grace from finishedAt. */
export function staffSettledMatchWhere(now = new Date()): Prisma.MatchWhereInput {
  const cutoff = staffGraceCutoff(now);
  return {
    OR: [
      { managedBy: "ESL" },
      { managedBy: "LCS" },
      { AND: [{ managedBy: "STAFF" }, { finishedAt: { lte: cutoff } }] },
    ],
  };
}
