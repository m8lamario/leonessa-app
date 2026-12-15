import { describe, expect, it } from "vitest";

import { dtoContainsPersonalKeys, publishedSponsorDto } from "./dto";

describe("published sponsor DTO", () => {
  it("exposes only placement and partner presentation keys", () => {
    const dto = publishedSponsorDto({
      placementId: "p1",
      partnerName: "Acme",
      logoUrl: "https://res.cloudinary.com/demo/image/upload/logo.png",
      websiteUrl: "https://acme.example",
      label: "Offerto da",
    });
    expect(Object.keys(dto).sort()).toEqual(
      ["label", "logoUrl", "partnerName", "placementId", "websiteUrl"].sort(),
    );
    expect(dtoContainsPersonalKeys(dto)).toBe(false);
  });

  it("fails if personal keys leak into the public payload", () => {
    expect(
      dtoContainsPersonalKeys({
        placementId: "p1",
        partnerName: "Acme",
        email: "hidden@example.com",
      }),
    ).toBe(true);
    expect(dtoContainsPersonalKeys({ nested: { userId: "u1" } })).toBe(true);
    expect(dtoContainsPersonalKeys({ firstName: "A" })).toBe(true);
    expect(dtoContainsPersonalKeys({ lastName: "B" })).toBe(true);
    expect(dtoContainsPersonalKeys({ surname: "C" })).toBe(true);
  });
});
