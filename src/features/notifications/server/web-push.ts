import "server-only";

import type { PushSendResult } from "./fcm";

/** Dry-run until VAPID keys and the web-push library are configured. */
export function isWebPushConfigured() {
  return false;
}

export function getVapidPublicKey(): string | null {
  return null;
}

export async function sendWebPushToSubscription(_input: {
  token: string;
  title: string;
  body: string;
  data: Record<string, string>;
}): Promise<PushSendResult> {
  return { ok: true, messageId: `dry-run-web-${Date.now()}` };
}
