import { describe, expect, it } from "vitest";

import { MVP_ADMIN_MAX_CANDIDATES, MVP_MIN_CANDIDATES } from "./mvp";
import { WEEKLY_SHORTLIST_MIN, WEEKLY_SHORTLIST_SIZE } from "./shortlist";

describe("admin candidate limits", () => {
  it("caps weekly shortlist at 5 and MVP between 2 and 10", () => {
    expect(WEEKLY_SHORTLIST_SIZE).toBe(5);
    expect(WEEKLY_SHORTLIST_MIN).toBe(3);
    expect(MVP_MIN_CANDIDATES).toBe(2);
    expect(MVP_ADMIN_MAX_CANDIDATES).toBe(10);
  });
});
