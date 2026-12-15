import { describe, expect, it } from "vitest";

import { isAllowedPartnerLogoUrl, parseWebsiteUrl, partnerLogoDeliveryUrl } from "./urls";

describe("sponsor URL allowlists", () => {
  it("accepts only the configured Cloudinary delivery host", () => {
    expect(
      isAllowedPartnerLogoUrl(
        "https://res.cloudinary.com/leonessa/image/upload/logo.png",
        "leonessa",
      ),
    ).toBe(true);
    expect(
      isAllowedPartnerLogoUrl("https://res.cloudinary.com/other/image/upload/logo.png", "leonessa"),
    ).toBe(false);
    expect(isAllowedPartnerLogoUrl("https://evil.example/logo.png", "leonessa")).toBe(false);
    expect(
      isAllowedPartnerLogoUrl("https://res.cloudinary.com/leonessa/image/upload/logo.png", ""),
    ).toBe(false);
  });

  it("builds the Cloudinary delivery URL from configured cloud, version, publicId and format", () => {
    expect(
      partnerLogoDeliveryUrl({
        cloudName: "leonessa",
        version: 1734288000,
        publicId: "leonessa/sponsors/p1/abc-uuid",
        format: "png",
      }),
    ).toBe(
      "https://res.cloudinary.com/leonessa/image/upload/v1734288000/leonessa/sponsors/p1/abc-uuid.png",
    );
    expect(
      partnerLogoDeliveryUrl({
        cloudName: "leonessa",
        version: 2,
        publicId: "/leonessa/sponsors/p1/abc-uuid",
        format: "JPEG",
      }),
    ).toBe("https://res.cloudinary.com/leonessa/image/upload/v2/leonessa/sponsors/p1/abc-uuid.jpg");
    expect(
      isAllowedPartnerLogoUrl(
        partnerLogoDeliveryUrl({
          cloudName: "leonessa",
          version: 1,
          publicId: "leonessa/sponsors/p1/abc",
          format: "webp",
        }),
        "leonessa",
      ),
    ).toBe(true);
  });

  it("accepts https website URLs with a host and max 300 characters", () => {
    expect(parseWebsiteUrl("https://partner.example/path")).toBe("https://partner.example/path");
    expect(parseWebsiteUrl("")).toBe(null);
    expect(parseWebsiteUrl(null)).toBe(null);
    expect(() => parseWebsiteUrl("http://partner.example")).toThrow(/https/);
    expect(() => parseWebsiteUrl("https://")).toThrow();
    expect(() => parseWebsiteUrl(`https://example.com/${"a".repeat(300)}`)).toThrow(/300/);
  });
});
