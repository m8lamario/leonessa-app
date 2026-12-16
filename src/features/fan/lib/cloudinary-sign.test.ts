import { describe, expect, it } from "vitest";

import {
  cloudinaryImageUploadUrl,
  cloudinaryPosterUrl,
  cloudinaryResponseSignature,
  goalClipFolder,
  publicIdInFolder,
  publicIdInSponsorFolder,
  signCloudinaryParams,
  sponsorLogoFolder,
  verifyCloudinaryResponseSignature,
} from "./cloudinary-sign";

describe("Cloudinary SHA-1 signatures", () => {
  it("matches the documented timestamp-only upload vector", () => {
    // https://cloudinary.com/documentation/authentication_signatures
    expect(signCloudinaryParams({ timestamp: 1315060510 }, "abcd")).toBe(
      "a21ad0f63beb4de2e5575204b79ab90bffb02c10",
    );
  });

  it("matches the documented public_id + timestamp vector", () => {
    expect(signCloudinaryParams({ public_id: "sample", timestamp: "1315060510" }, "abcd")).toBe(
      "c3470533147774275dd37996cc4d0e68fd03cd4f",
    );
  });

  it("matches the documented upload-response signature string", () => {
    // Same SHA-1 as upload signing on public_id+version.
    // https://cloudinary.com/documentation/response_signatures
    // (the hex printed on that page is stale; it belongs to an older
    // public_id=sample_image&timestamp=... example.)
    expect(cloudinaryResponseSignature({ publicId: "sample", version: 1315060510, apiSecret: "abcd" })).toBe(
      "912d90b6fe28aa6820cf928bc440a65a0f36e002",
    );
    expect(
      verifyCloudinaryResponseSignature({
        publicId: "sample",
        version: 1315060510,
        signature: "912d90b6fe28aa6820cf928bc440a65a0f36e002",
        apiSecret: "abcd",
      }),
    ).toBe(true);
    expect(
      verifyCloudinaryResponseSignature({
        publicId: "sample",
        version: 1315060510,
        signature: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        apiSecret: "abcd",
      }),
    ).toBe(false);
  });

  it("rejects a tampered public_id even if the signature looks hex", () => {
    const signature = cloudinaryResponseSignature({
      publicId: "leonessa/goals/2026-W50/ok",
      version: 1,
      apiSecret: "secret",
    });
    expect(
      verifyCloudinaryResponseSignature({
        publicId: "https://evil.example/video.mp4",
        version: 1,
        signature,
        apiSecret: "secret",
      }),
    ).toBe(false);
  });

  it("scopes public ids to the signed week folder", () => {
    expect(goalClipFolder("2026-W50")).toBe("leonessa/goals/2026-W50");
    expect(publicIdInFolder("2026-W50", "leonessa/goals/2026-W50/abc")).toBe(true);
    expect(publicIdInFolder("2026-W50", "leonessa/goals/2026-W49/abc")).toBe(false);
    expect(publicIdInFolder("2026-W50", "leonessa/goals/2026-W50/")).toBe(false);
    expect(publicIdInFolder("2026-W50", "leonessa/goals/2026-W50/../other")).toBe(false);
  });

  it("builds a so_0 jpg poster from the public id", () => {
    expect(cloudinaryPosterUrl("demo", "dog")).toBe("https://res.cloudinary.com/demo/video/upload/so_0/dog.jpg");
    expect(cloudinaryPosterUrl("demo", "docs/walking_talking")).toBe(
      "https://res.cloudinary.com/demo/video/upload/so_0/docs/walking_talking.jpg",
    );
  });

  it("scopes sponsor logos to leonessa/sponsors/{partnerId}", () => {
    expect(sponsorLogoFolder("p1")).toBe("leonessa/sponsors/p1");
    expect(publicIdInSponsorFolder("p1", "leonessa/sponsors/p1/abc")).toBe(true);
    expect(publicIdInSponsorFolder("p1", "leonessa/sponsors/p2/abc")).toBe(false);
    expect(publicIdInSponsorFolder("p1", "leonessa/sponsors/p1/../other")).toBe(false);
    expect(cloudinaryImageUploadUrl("demo")).toBe("https://api.cloudinary.com/v1_1/demo/image/upload");
  });
});
