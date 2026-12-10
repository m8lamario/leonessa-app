import { isDevFallbackContext } from "@/lib/dev-fallbacks";

export const GOAL_CLIP_MAX_PER_WEEK = 4;
export const GOAL_CLIP_MAX_DURATION_SECONDS = 20;
export const GOAL_CLIP_MAX_BYTES = 20 * 1024 * 1024;
export const GOAL_CLIP_ALLOWED_FORMATS = ["mp4", "webm", "mov"] as const;
export const GOAL_CLIP_ACCEPT = "video/mp4,video/webm,video/quicktime";

export type GoalClipEnvInput = {
  nodeEnv?: string;
  vercelEnv?: string;
  cloudName?: string;
  apiKey?: string;
  apiSecret?: string;
  devPreview?: string;
};

export function isCloudinaryUploadConfigured(input: GoalClipEnvInput): boolean {
  return Boolean(input.cloudName?.trim() && input.apiKey?.trim() && input.apiSecret?.trim());
}

/**
 * Fan "Gol della settimana" is hidden unless Cloudinary is configured.
 * `FAN_GOALS_DEV_PREVIEW=1` shows the section in non-production so seed demo
 * URLs work locally; it is ignored when NODE_ENV or VERCEL_ENV is production.
 */
export function isGoalClipsFanSurfaceEnabled(input: GoalClipEnvInput): boolean {
  if (
    isDevFallbackContext({ nodeEnv: input.nodeEnv, vercelEnv: input.vercelEnv }) &&
    input.devPreview === "1"
  ) {
    return true;
  }
  return Boolean(input.cloudName?.trim());
}

export function normalizeClipFormat(format: string): string {
  const lower = format.trim().toLowerCase().replace(/^\./, "");
  if (lower === "quicktime" || lower === "qt") return "mov";
  return lower;
}

export function isAllowedClipFormat(format: string): boolean {
  const normalized = normalizeClipFormat(format);
  return (GOAL_CLIP_ALLOWED_FORMATS as readonly string[]).includes(normalized);
}

export function isAllowedClipMime(mime: string): boolean {
  const lower = mime.trim().toLowerCase();
  return lower === "video/mp4" || lower === "video/webm" || lower === "video/quicktime";
}

export function clipConstraintError(input: {
  bytes: number;
  durationSeconds: number;
  format: string;
}): string | null {
  if (!isAllowedClipFormat(input.format)) {
    return "Formato non ammesso. Usa mp4, webm o mov.";
  }
  if (!Number.isFinite(input.bytes) || input.bytes <= 0 || input.bytes > GOAL_CLIP_MAX_BYTES) {
    return "Il file supera i 20 MB.";
  }
  if (
    !Number.isFinite(input.durationSeconds) ||
    input.durationSeconds <= 0 ||
    input.durationSeconds > GOAL_CLIP_MAX_DURATION_SECONDS
  ) {
    return "La clip deve durare al massimo 20 secondi.";
  }
  return null;
}
