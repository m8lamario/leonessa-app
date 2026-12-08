import { describe, expect, it } from "vitest";

import { markRouteStale, takeRouteStale } from "./route-bust";

describe("route-bust", () => {
  it("marks a path stale and takes it once", () => {
    markRouteStale("/fanta");
    expect(takeRouteStale("/fanta")).toBe(true);
    expect(takeRouteStale("/fanta")).toBe(false);
  });

  it("does not take an unmarked path", () => {
    expect(takeRouteStale("/ranking")).toBe(false);
  });
});
