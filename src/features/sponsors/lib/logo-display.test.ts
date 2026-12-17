import { describe, expect, it } from "vitest";

import { shouldShowPartnerLogoImage } from "./logo-display";

describe("shouldShowPartnerLogoImage", () => {
  it("shows the image only while a logo URL is present and has not failed", () => {
    expect(shouldShowPartnerLogoImage("https://res.cloudinary.com/leonessa/logo.png", false)).toBe(
      true,
    );
    expect(shouldShowPartnerLogoImage("https://res.cloudinary.com/leonessa/logo.png", true)).toBe(
      false,
    );
    expect(shouldShowPartnerLogoImage(null, false)).toBe(false);
    expect(shouldShowPartnerLogoImage("", true)).toBe(false);
  });
});
