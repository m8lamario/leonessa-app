import { describe, expect, it } from "vitest";

import { isRewardOutsideWindow } from "./reward-window";

describe("reward date window", () => {
  const now = new Date("2026-09-06T12:00:00.000Z");

  it("allows rewards without dates", () => {
    expect(isRewardOutsideWindow({ startsAt: null, endsAt: null }, now)).toBe(false);
  });

  it("blocks rewards before the start date", () => {
    expect(
      isRewardOutsideWindow({ startsAt: "2026-09-07T00:00:00.000Z", endsAt: null }, now),
    ).toBe(true);
  });

  it("blocks rewards after the end date", () => {
    expect(
      isRewardOutsideWindow({ startsAt: null, endsAt: "2026-09-05T00:00:00.000Z" }, now),
    ).toBe(true);
  });

  it("allows rewards inside the window", () => {
    expect(
      isRewardOutsideWindow(
        { startsAt: "2026-09-01T00:00:00.000Z", endsAt: "2026-09-10T00:00:00.000Z" },
        now,
      ),
    ).toBe(false);
  });
});
