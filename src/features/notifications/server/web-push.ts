import "server-only";

import { env } from "@/env";
import { logger } from "@/lib/logger";

import type { PushSendResult } from "./fcm";

function vapidConfig() {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  const subject = env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}

export function isWebPushConfigured() {
  return vapidConfig() !== null;
}

export function getVapidPublicKey(): string | null {
  return vapidConfig()?.publicKey ?? null;
}

function parseSubscription(token: string): {
  endpoint: string;
  keys: { p256dh: string; auth: string };
} | null {
  try {
    const parsed = JSON.parse(token) as {
      endpoint?: unknown;
      keys?: { p256dh?: unknown; auth?: unknown };
    };
    if (
      typeof parsed.endpoint !== "string" ||
      typeof parsed.keys?.p256dh !== "string" ||
      typeof parsed.keys?.auth !== "string"
    ) {
      return null;
    }
    return {
      endpoint: parsed.endpoint,
      keys: { p256dh: parsed.keys.p256dh, auth: parsed.keys.auth },
    };
  } catch {
    return null;
  }
}

export async function sendWebPushToSubscription(input: {
  token: string;
  title: string;
  body: string;
  data: Record<string, string>;
}): Promise<PushSendResult> {
  const vapid = vapidConfig();
  if (!vapid) {
    logger.info("Web push dry-run (VAPID keys missing)");
    return { ok: true, messageId: `dry-run-web-${Date.now()}` };
  }

  const subscription = parseSubscription(input.token);
  if (!subscription) {
    return {
      ok: false,
      errorCode: "invalid-subscription",
      errorMessage: "Subscription web push non valida.",
      invalidToken: true,
    };
  }

  const webpush = await import("web-push");
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  try {
    const result = await webpush.sendNotification(
      subscription,
      JSON.stringify({
        title: input.title,
        body: input.body,
        data: input.data,
      }),
    );
    return { ok: true, messageId: String(result.statusCode) };
  } catch (error) {
    const statusCode =
      error && typeof error === "object" && "statusCode" in error
        ? Number((error as { statusCode: unknown }).statusCode)
        : 0;
    const invalidToken = statusCode === 404 || statusCode === 410;
    const message = error instanceof Error ? error.message : "Web push send failed";
    logger.warn({ err: error, statusCode }, "Web push send failed");
    return {
      ok: false,
      errorCode: statusCode ? `web-push/${statusCode}` : "web-push/error",
      errorMessage: message,
      invalidToken,
    };
  }
}
