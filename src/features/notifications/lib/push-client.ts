"use client";

import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { useSyncExternalStore } from "react";

import { ANDROID_MATCH_UPDATES_CHANNEL_ID } from "../constants";

export type PushRegisterResult =
  | { status: "registered"; token: string }
  | { status: "denied" }
  | { status: "prompt_needed" }
  | { status: "unsupported" }
  | { status: "error"; message: string };

export type PushPermissionStatus = "granted" | "denied" | "prompt" | "unsupported";

function subscribeNativePush() {
  return () => undefined;
}

export function useNativePushPlatform() {
  return useSyncExternalStore(
    subscribeNativePush,
    () => Capacitor.isNativePlatform(),
    () => false,
  );
}

async function ensureAndroidMatchUpdatesChannel() {
  if (Capacitor.getPlatform() !== "android") return;
  await PushNotifications.createChannel({
    id: ANDROID_MATCH_UPDATES_CHANNEL_ID,
    name: "Aggiornamenti partita",
    description: "Calcio d'inizio, gol e risultati delle partite che segui",
    importance: 5,
    visibility: 1,
    vibration: true,
  });
}

async function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export async function registerWebPushSubscription(publicKey: string): Promise<PushRegisterResult> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !publicKey) {
    return { status: "unsupported" };
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return permission === "denied" ? { status: "denied" } : { status: "prompt_needed" };
    }
    const registration = await navigator.serviceWorker.register("/sw.js");
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: await urlBase64ToUint8Array(publicKey),
      }));
    await postDevice(JSON.stringify(subscription), "web");
    return { status: "registered", token: JSON.stringify(subscription) };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Errore registrazione web push",
    };
  }
}

export async function getPushPermissionStatus(): Promise<PushPermissionStatus> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof Notification === "undefined") return "unsupported";
    if (Notification.permission === "granted") return "granted";
    if (Notification.permission === "denied") return "denied";
    return "prompt";
  }
  try {
    const permission = await PushNotifications.checkPermissions();
    if (permission.receive === "granted") return "granted";
    if (permission.receive === "denied") return "denied";
    return "prompt";
  } catch {
    return "unsupported";
  }
}

async function postDevice(token: string, platform: string) {
  const response = await fetch("/api/push/devices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, platform }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload.message === "string" ? payload.message : "Errore registrazione device",
    );
  }
}

/**
 * Registers the native push token with the backend.
 * By default does not request permission until `requestPermission` is true
 * (first follow flow).
 */
export async function ensurePushPermissionAndRegister(options?: {
  requestPermission?: boolean;
}): Promise<PushRegisterResult> {
  if (!Capacitor.isNativePlatform()) {
    return { status: "unsupported" };
  }

  try {
    let permission = await PushNotifications.checkPermissions();
    if (permission.receive === "prompt" || permission.receive === "prompt-with-rationale") {
      if (!options?.requestPermission) {
        return { status: "prompt_needed" };
      }
      permission = await PushNotifications.requestPermissions();
    }

    if (permission.receive !== "granted") {
      return { status: "denied" };
    }

    const token = await new Promise<string>((resolve, reject) => {
      let registrationHandle: { remove: () => Promise<void> } | undefined;
      let errorHandle: { remove: () => Promise<void> } | undefined;
      const timeout = window.setTimeout(() => {
        void registrationHandle?.remove();
        void errorHandle?.remove();
        reject(new Error("Token non disponibile"));
      }, 12_000);

      void PushNotifications.addListener("registration", (event) => {
        window.clearTimeout(timeout);
        void registrationHandle?.remove();
        void errorHandle?.remove();
        resolve(event.value);
      }).then((handle) => {
        registrationHandle = handle;
      });

      void PushNotifications.addListener("registrationError", (event) => {
        window.clearTimeout(timeout);
        void registrationHandle?.remove();
        void errorHandle?.remove();
        reject(new Error(event.error));
      }).then((handle) => {
        errorHandle = handle;
      });

      void ensureAndroidMatchUpdatesChannel()
        .catch(() => undefined)
        .then(() => PushNotifications.register());
    });

    const platform = Capacitor.getPlatform() === "ios" ? "ios" : "android";
    await postDevice(token, platform);
    return { status: "registered", token };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Errore registrazione device",
    };
  }
}
