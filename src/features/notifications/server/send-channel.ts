import "server-only";

import type { PushDevice } from "@prisma/client";

import { isPushProviderConfigured, sendPushToToken, type PushSendResult } from "./fcm";
import { isWebPushConfigured, sendWebPushToSubscription } from "./web-push";

export type FanPushPayload = {
  title: string;
  body: string;
  data: Record<string, string>;
};

export function isPushSendConfigured() {
  return isPushProviderConfigured() || isWebPushConfigured();
}

/**
 * Dispatches a push to a registered device. iOS is out of scope for this block.
 * Web push is dry-run when VAPID keys are missing.
 */
export async function sendFanPush(
  device: Pick<PushDevice, "id" | "token" | "platform">,
  payload: FanPushPayload,
): Promise<PushSendResult> {
  if (device.platform === "ios") {
    return {
      ok: false,
      errorCode: "unsupported_platform",
      errorMessage: "iOS fuori scope",
      invalidToken: false,
    };
  }

  if (device.platform === "web") {
    return sendWebPushToSubscription({
      token: device.token,
      title: payload.title,
      body: payload.body,
      data: payload.data,
    });
  }

  return sendPushToToken({
    token: device.token,
    title: payload.title,
    body: payload.body,
    data: payload.data,
  });
}
