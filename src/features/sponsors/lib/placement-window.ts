export const MAX_PUBLISHED_PER_SURFACE = 3;

export type TimeWindow = {
  startsAt: Date | null;
  endsAt: Date | null;
};

/** A global placement (competitionId null) is visible for every competition. */
export function publishedCompetitionOr(
  competitionId: string,
): Array<{ competitionId: string | null }> {
  return [{ competitionId }, { competitionId: null }];
}

/**
 * Overlap bucket for publication: a global placement collides with every
 * competition on the same surface; a scoped one collides with its competition
 * and with globals.
 */
export function overlappingCompetitionWhere(competitionId: string | null): {
  OR?: Array<{ competitionId: string | null }>;
} {
  if (competitionId == null) return {};
  return { OR: publishedCompetitionOr(competitionId) };
}

function dateMs(value: Date | null): number | null {
  return value ? value.getTime() : null;
}

export function publishedPlacementConstraintsChanged(
  previous: {
    surface: string;
    competitionId: string | null;
    startsAt: Date | null;
    endsAt: Date | null;
  },
  next: {
    surface: string;
    competitionId: string | null;
    startsAt: Date | null;
    endsAt: Date | null;
  },
): boolean {
  return (
    previous.surface !== next.surface ||
    previous.competitionId !== next.competitionId ||
    dateMs(previous.startsAt) !== dateMs(next.startsAt) ||
    dateMs(previous.endsAt) !== dateMs(next.endsAt)
  );
}

export function isOpenWindow(window: TimeWindow, now: Date): boolean {
  if (window.startsAt && now < window.startsAt) return false;
  if (window.endsAt && now > window.endsAt) return false;
  return true;
}

export function windowsOverlap(left: TimeWindow, right: TimeWindow): boolean {
  if (left.endsAt && right.startsAt && left.endsAt <= right.startsAt) return false;
  if (right.endsAt && left.startsAt && right.endsAt <= left.startsAt) return false;
  return true;
}

export function countOverlappingWindows(candidate: TimeWindow, others: TimeWindow[]): number {
  return others.filter((other) => windowsOverlap(candidate, other)).length;
}

export function invalidDateRange(window: TimeWindow): boolean {
  return Boolean(window.startsAt && window.endsAt && window.endsAt <= window.startsAt);
}

export const NAME_ONLY_PUBLISH_MESSAGE =
  "Il partner non ha un logo: conferma la pubblicazione con il solo nome";

export function requiresNameOnlyConfirmation(hasLogo: boolean, confirmNameOnly?: boolean): boolean {
  return !hasLogo && confirmNameOnly !== true;
}
