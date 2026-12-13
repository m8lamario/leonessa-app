import { describe, expect, it } from "vitest";

import { postLoginPath } from "./post-login-path";

describe("postLoginPath", () => {
  it("sends a PLAYER landing on /dashboard to the player workspace", () => {
    expect(postLoginPath("/dashboard", "PLAYER")).toBe("/player-workspace");
  });

  it("leaves STAFF, school rep, and failed context fetch on /dashboard", () => {
    expect(postLoginPath("/dashboard", "STAFF")).toBe("/dashboard");
    expect(postLoginPath("/dashboard", "SCHOOL_REP")).toBe("/dashboard");
    expect(postLoginPath("/dashboard", undefined)).toBe("/dashboard");
    expect(postLoginPath("/dashboard", null)).toBe("/dashboard");
  });

  it("does not override onboarding or profile destinations", () => {
    expect(postLoginPath("/onboarding", "PLAYER")).toBe("/onboarding");
    expect(postLoginPath("/profile", "PLAYER")).toBe("/profile");
  });

  it("applies the PLAYER landing after collapsing an unknown callback to /dashboard", () => {
    expect(postLoginPath("/staff", "USER")).toBe("/dashboard");
    expect(postLoginPath("/staff", "PLAYER")).toBe("/player-workspace");
  });
});
