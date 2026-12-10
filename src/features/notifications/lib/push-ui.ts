import type { PushPermissionStatus } from "./push-client";

export const WEB_PUSH_UNAVAILABLE_COPY =
  "Non disponibile in questo browser: usa l'app Android";

export const PUSH_DENIED_HINT =
  "Sbloccale dalle impostazioni del telefono o del browser, poi riprova.";

export function isWebPushUnavailable(isNative: boolean, vapidPublicKey: string | null): boolean {
  return !isNative && !vapidPublicKey;
}

export function pushPermissionLabel(
  status: PushPermissionStatus,
  unavailable: boolean,
): string {
  if (unavailable || status === "unsupported") return WEB_PUSH_UNAVAILABLE_COPY;
  if (status === "granted") return "Concesso";
  if (status === "denied") return "Negato";
  return "Non richiesto";
}

export function pushPermissionAction(
  status: PushPermissionStatus,
  unavailable: boolean,
): "enable" | "retry" | null {
  if (unavailable) return null;
  if (status === "prompt") return "enable";
  if (status === "denied") return "retry";
  return null;
}
