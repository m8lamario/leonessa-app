import { describe, expect, it } from "vitest";

import { romeDayBounds, romeDayKey } from "./rome-day";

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
