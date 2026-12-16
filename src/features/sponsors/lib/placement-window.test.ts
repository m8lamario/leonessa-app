import { describe, expect, it } from "vitest";

import {
  countOverlappingWindows,
  invalidDateRange,
  isOpenWindow,
  MAX_PUBLISHED_PER_SURFACE,
  overlappingCompetitionWhere,
  publishedCompetitionOr,
  publishedPlacementConstraintsChanged,
  windowsOverlap,
} from "./placement-window";

const t = (iso: string) => new Date(iso);

describe("sponsor placement windows", () => {
  it("treats null bounds as open", () => {
    const now = t("2026-04-10T12:00:00.000Z");
    expect(isOpenWindow({ startsAt: null, endsAt: null }, now)).toBe(true);
    expect(isOpenWindow({ startsAt: t("2026-04-01T00:00:00.000Z"), endsAt: null }, now)).toBe(true);
    expect(isOpenWindow({ startsAt: null, endsAt: t("2026-04-30T00:00:00.000Z") }, now)).toBe(true);
    expect(isOpenWindow({ startsAt: t("2026-04-11T00:00:00.000Z"), endsAt: null }, now)).toBe(
      false,
    );
    expect(isOpenWindow({ startsAt: null, endsAt: t("2026-04-09T00:00:00.000Z") }, now)).toBe(
      false,
    );
  });

  it("detects overlapping open-ended windows", () => {
    expect(
      windowsOverlap(
        { startsAt: t("2026-04-01T00:00:00.000Z"), endsAt: t("2026-04-10T00:00:00.000Z") },
        { startsAt: t("2026-04-10T00:00:00.000Z"), endsAt: t("2026-04-20T00:00:00.000Z") },
      ),
    ).toBe(false);
    expect(
      windowsOverlap(
        { startsAt: t("2026-04-01T00:00:00.000Z"), endsAt: t("2026-04-11T00:00:00.000Z") },
        { startsAt: t("2026-04-10T00:00:00.000Z"), endsAt: t("2026-04-20T00:00:00.000Z") },
      ),
    ).toBe(true);
    expect(windowsOverlap({ startsAt: null, endsAt: null }, { startsAt: null, endsAt: null })).toBe(
      true,
    );
  });

  it("rejects a fourth overlapping published window", () => {
    const candidate = {
      startsAt: t("2026-04-01T00:00:00.000Z"),
      endsAt: t("2026-04-30T00:00:00.000Z"),
    };
    const others = [
      { startsAt: null, endsAt: null },
      { startsAt: t("2026-03-01T00:00:00.000Z"), endsAt: t("2026-05-01T00:00:00.000Z") },
      { startsAt: t("2026-04-15T00:00:00.000Z"), endsAt: null },
    ];
    expect(countOverlappingWindows(candidate, others)).toBe(MAX_PUBLISHED_PER_SURFACE);
    expect(countOverlappingWindows(candidate, others) >= MAX_PUBLISHED_PER_SURFACE).toBe(true);
  });

  it("includes global placements (competitionId null) when filtering by competition", () => {
    expect(publishedCompetitionOr("cup-a")).toEqual([
      { competitionId: "cup-a" },
      { competitionId: null },
    ]);
    expect(overlappingCompetitionWhere("cup-a")).toEqual({
      OR: [{ competitionId: "cup-a" }, { competitionId: null }],
    });
    expect(overlappingCompetitionWhere(null)).toEqual({});
  });

  it("detects published constraint changes on surface, competition or period", () => {
    const base = {
      surface: "MATCH_LIVE",
      competitionId: "cup-a",
      startsAt: t("2026-04-01T00:00:00.000Z"),
      endsAt: t("2026-04-30T00:00:00.000Z"),
    };
    expect(publishedPlacementConstraintsChanged(base, { ...base })).toBe(false);
    expect(publishedPlacementConstraintsChanged(base, { ...base, surface: "MVP_AWARD" })).toBe(
      true,
    );
    expect(publishedPlacementConstraintsChanged(base, { ...base, competitionId: null })).toBe(true);
    expect(
      publishedPlacementConstraintsChanged(base, {
        ...base,
        endsAt: t("2026-05-01T00:00:00.000Z"),
      }),
    ).toBe(true);
    expect(
      publishedPlacementConstraintsChanged(base, {
        ...base,
        startsAt: t("2026-04-01T00:00:00.000Z"),
      }),
    ).toBe(false);
  });

  it("flags endsAt <= startsAt", () => {
    expect(
      invalidDateRange({
        startsAt: t("2026-04-10T00:00:00.000Z"),
        endsAt: t("2026-04-10T00:00:00.000Z"),
      }),
    ).toBe(true);
    expect(
      invalidDateRange({
        startsAt: t("2026-04-10T00:00:00.000Z"),
        endsAt: t("2026-04-09T00:00:00.000Z"),
      }),
    ).toBe(true);
    expect(
      invalidDateRange({
        startsAt: t("2026-04-10T00:00:00.000Z"),
        endsAt: t("2026-04-11T00:00:00.000Z"),
      }),
    ).toBe(false);
  });
});
