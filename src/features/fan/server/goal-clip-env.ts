import "server-only";

import { env } from "@/env";

import {
  isCloudinaryUploadConfigured,
  isGoalClipsFanSurfaceEnabled,
  type GoalClipEnvInput,
} from "../lib/goal-clip-config";

export function goalClipEnv(): GoalClipEnvInput {
  return {
    cloudName: env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
    devPreview: env.FAN_GOALS_DEV_PREVIEW,
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.VERCEL_ENV,
  };
}

export function goalClipsFanEnabled() {
  return isGoalClipsFanSurfaceEnabled(goalClipEnv());
}

export function cloudinaryUploadEnabled() {
  return isCloudinaryUploadConfigured(goalClipEnv());
}

export function requireCloudinaryUploadConfig() {
  const input = goalClipEnv();
  if (!isCloudinaryUploadConfigured(input)) {
    return null;
  }
  return {
    cloudName: input.cloudName!.trim(),
    apiKey: input.apiKey!.trim(),
    apiSecret: input.apiSecret!.trim(),
  };
}
