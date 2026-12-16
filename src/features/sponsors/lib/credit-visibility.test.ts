import { describe, expect, it } from "vitest";

import { shouldShowSponsorCredit } from "./credit-visibility";

describe("sponsor award credit visibility", () => {
  it("shows while voting is open or awaiting admin", () => {
    expect(shouldShowSponsorCredit("OPEN")).toBe(true);
    expect(shouldShowSponsorCredit("AWAITING_ADMIN")).toBe(true);
  });

  it("shows on CLOSED only when there is a winner", () => {
    expect(shouldShowSponsorCredit("CLOSED", { hasWinner: true })).toBe(true);
    expect(shouldShowSponsorCredit("CLOSED")).toBe(false);
    expect(shouldShowSponsorCredit("CLOSED", { hasWinner: false })).toBe(false);
  });

  it("never shows on empty or missing states", () => {
    expect(shouldShowSponsorCredit("EMPTY")).toBe(false);
    expect(shouldShowSponsorCredit("MISSING")).toBe(false);
    expect(shouldShowSponsorCredit("NONE")).toBe(false);
    expect(shouldShowSponsorCredit("SKIPPED")).toBe(false);
  });
});
