import { describe, expect, it } from "vitest";

import {
  clipConstraintError,
  GOAL_CLIP_MAX_BYTES,
  isAllowedClipFormat,
  isCloudinaryUploadConfigured,
  isGoalClipsFanSurfaceEnabled,
  normalizeClipFormat,
} from "./goal-clip-config";

const configured = {
  cloudName: "leonessa",
  apiKey: "key",
  apiSecret: "secret",
  nodeEnv: "production",
  vercelEnv: "production",
};

describe("goal clip feature flags", () => {
  it("hides the fan surface without Cloudinary env", () => {
    expect(isGoalClipsFanSurfaceEnabled({ nodeEnv: "production", vercelEnv: "production" })).toBe(false);
    expect(isGoalClipsFanSurfaceEnabled({ nodeEnv: "development" })).toBe(false);
  });

  it("shows the fan surface when the cloud name is set", () => {
    expect(isGoalClipsFanSurfaceEnabled({ ...configured })).toBe(true);
    expect(
      isGoalClipsFanSurfaceEnabled({ cloudName: "demo", nodeEnv: "development" }),
    ).toBe(true);
  });

  it("allows FAN_GOALS_DEV_PREVIEW only outside production", () => {
    expect(
      isGoalClipsFanSurfaceEnabled({
        nodeEnv: "development",
        vercelEnv: "preview",
        devPreview: "1",
      }),
    ).toBe(true);
    expect(
      isGoalClipsFanSurfaceEnabled({
        nodeEnv: "production",
        vercelEnv: "production",
        devPreview: "1",
      }),
    ).toBe(false);
    expect(
      isGoalClipsFanSurfaceEnabled({
        nodeEnv: "development",
        vercelEnv: "production",
        devPreview: "1",
      }),
    ).toBe(false);
  });

  it("requires all three Cloudinary secrets for upload", () => {
    expect(isCloudinaryUploadConfigured(configured)).toBe(true);
    expect(isCloudinaryUploadConfigured({ ...configured, apiSecret: undefined })).toBe(false);
    expect(isCloudinaryUploadConfigured({ cloudName: "x", nodeEnv: "development", devPreview: "1" })).toBe(
      false,
    );
  });
});

describe("goal clip constraints", () => {
  it("accepts mp4/webm/mov and aliases quicktime", () => {
    expect(isAllowedClipFormat("mp4")).toBe(true);
    expect(isAllowedClipFormat("WEBM")).toBe(true);
    expect(normalizeClipFormat("quicktime")).toBe("mov");
    expect(isAllowedClipFormat("mov")).toBe(true);
    expect(isAllowedClipFormat("avi")).toBe(false);
  });

  it("rejects oversize, overlong, and empty files", () => {
    expect(clipConstraintError({ bytes: 1_000, durationSeconds: 12, format: "mp4" })).toBeNull();
    expect(clipConstraintError({ bytes: GOAL_CLIP_MAX_BYTES + 1, durationSeconds: 5, format: "mp4" })).toMatch(
      /20 MB/,
    );
    expect(clipConstraintError({ bytes: 100, durationSeconds: 20.01, format: "mp4" })).toMatch(/20 secondi/);
    expect(clipConstraintError({ bytes: 100, durationSeconds: 8, format: "avi" })).toMatch(/Formato/);
  });
});
