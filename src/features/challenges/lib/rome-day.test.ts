import { describe, expect, it } from "vitest";

import { romeDayBounds, romeDayKey, romeWeekBounds, romeWeekKey } from "./rome-day";

describe("rome day key", () => {
  it("uses Europe/Rome calendar date, not UTC", () => {
    expect(romeDayKey(new Date("2026-06-15T21:30:00.000Z"))).toBe("2026-06-15");
    expect(romeDayKey(new Date("2026-06-15T22:30:00.000Z"))).toBe("2026-06-16");
  });

  it("returns half-open bounds that cover the Rome day", () => {
    const { start, end } = romeDayBounds("2026-06-15");
    expect(romeDayKey(start)).toBe("2026-06-15");
    expect(romeDayKey(new Date(end.getTime() - 1))).toBe("2026-06-15");
    expect(romeDayKey(end)).toBe("2026-06-16");
  });
});

describe("rome week key", () => {
  it("uses the Monday of the Europe/Rome week as the ISO week key", () => {
    expect(romeWeekKey(new Date("2027-03-22T00:00:00.000+01:00"))).toBe("2027-W12");
    expect(romeWeekKey(new Date("2027-03-28T12:00:00.000+02:00"))).toBe("2027-W12");
  });

  it("keeps 28/03/2027 DST spring-forward inside a CET start and CEST end", () => {
    const { start, end } = romeWeekBounds("2027-W12");
    expect(start.toISOString()).toBe("2027-03-21T23:00:00.000Z");
    expect(end.toISOString()).toBe("2027-03-28T22:00:00.000Z");
    expect(romeWeekKey(new Date("2027-03-28T01:30:00.000Z"))).toBe("2027-W12");
    expect(romeWeekKey(end)).toBe("2027-W13");
  });

  it("keeps 31/10/2027 DST fall-back inside a CEST start and CET end", () => {
    const { start, end } = romeWeekBounds("2027-W43");
    expect(start.toISOString()).toBe("2027-10-24T22:00:00.000Z");
    expect(end.toISOString()).toBe("2027-10-31T23:00:00.000Z");
    expect(romeWeekKey(new Date("2027-10-31T12:00:00.000Z"))).toBe("2027-W43");
    expect(romeWeekKey(end)).toBe("2027-W44");
  });
});
