import { describe, expect, it } from "vitest";

import { isWithinQuietHours, nextQuietHoursEnd } from "./quiet-hours";

describe("quiet hours Europe/Rome", () => {
  it("treats 22:00–07:59 as quiet and 08:00–21:59 as open", () => {
    expect(isWithinQuietHours(new Date("2026-12-09T20:59:00.000Z"))).toBe(false);
    expect(isWithinQuietHours(new Date("2026-12-09T21:00:00.000Z"))).toBe(true);
    expect(isWithinQuietHours(new Date("2026-12-09T06:59:59.000Z"))).toBe(true);
    expect(isWithinQuietHours(new Date("2026-12-09T07:00:00.000Z"))).toBe(false);
    expect(isWithinQuietHours(new Date("2026-12-09T12:00:00.000Z"))).toBe(false);
  });

  it("schedules the next 08:00 Europe/Rome from evening and from night", () => {
    const fromEvening = nextQuietHoursEnd(new Date("2026-12-09T21:30:00.000Z"));
    expect(fromEvening.toISOString()).toBe("2026-12-10T07:00:00.000Z");

    const fromNight = nextQuietHoursEnd(new Date("2026-12-10T02:15:00.000Z"));
    expect(fromNight.toISOString()).toBe("2026-12-10T07:00:00.000Z");
  });
});
