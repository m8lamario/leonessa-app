import { afterEach, describe, expect, it, vi } from "vitest";

describe("fan analytics helper", () => {
  afterEach(() => {
    vi.resetModules();
    delete process.env.NEXT_PUBLIC_POSTHOG_KEY;
  });

  it("is a no-op when NEXT_PUBLIC_POSTHOG_KEY is missing", async () => {
    delete process.env.NEXT_PUBLIC_POSTHOG_KEY;
    const { captureFanEvent, isFanAnalyticsEnabled } = await import("./analytics");
    expect(isFanAnalyticsEnabled()).toBe(false);
    expect(() =>
      captureFanEvent("prediction_submitted", { choice: "HOME" }, "user-1"),
    ).not.toThrow();
  });
});
