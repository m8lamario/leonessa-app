import { describe, expect, it } from "vitest";

import { formatEconomyAmount } from "./format";

describe("formatEconomyAmount", () => {
  it("formats full Italian thousands on desktop", () => {
    expect(formatEconomyAmount(8420)).toBe("8.420");
    expect(formatEconomyAmount(2450)).toBe("2.450");
  });

  it("compacts XP for the mobile nav", () => {
    expect(formatEconomyAmount(8420, true)).toBe("8,4k");
    expect(formatEconomyAmount(999, true)).toBe("999");
  });
});
