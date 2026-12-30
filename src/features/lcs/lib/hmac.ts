import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const HMAC_MAX_SKEW_SECONDS = 300;
export const HMAC_NONCE_TTL_SECONDS = 2 * HMAC_MAX_SKEW_SECONDS + 60;
export const HMAC_BODY_MAX_BYTES = 16 * 1024;
export const LCS_SERVICE_ID = "lega-calcio-studenti";
export const LEONESSA_SERVICE_ID = "leonessa-app";

export function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

export function buildSigningString(params: {
  timestamp: string;
  nonce: string;
  method: string;
  pathWithQuery: string;
  rawBody: Buffer | string;
}): string {
  const bodyHash = sha256Hex(params.rawBody);
  return `${params.timestamp}.${params.nonce}.${params.method}.${params.pathWithQuery}.${bodyHash}`;
}

export function signHmacSha256(secret: string, signingString: string): string {
  return createHmac("sha256", secret).update(signingString).digest("hex");
}

export function timingSafeEqualHex(left: string, right: string): boolean {
  if (!/^[0-9a-f]+$/i.test(left) || !/^[0-9a-f]+$/i.test(right)) return false;
  if (left.length !== right.length || left.length % 2 !== 0) return false;
  try {
    return timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
  } catch {
    return false;
  }
}

export function verifyHmacSha256(secret: string, signingString: string, signatureHex: string): boolean {
  if (!/^[0-9a-f]+$/i.test(signatureHex) || signatureHex.length % 2 !== 0) {
    return false;
  }
  const expected = signHmacSha256(secret, signingString);
  return timingSafeEqualHex(expected, signatureHex.toLowerCase());
}

export function parseUnixTimestamp(raw: string | null): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return null;
  return n;
}

export function isTimestampFresh(
  unixSeconds: number,
  nowSeconds = Math.floor(Date.now() / 1000),
  skew = HMAC_MAX_SKEW_SECONDS,
): boolean {
  return Math.abs(nowSeconds - unixSeconds) <= skew;
}

export function newNonce(): string {
  return randomBytes(16).toString("hex");
}

export function unixTimestampSeconds(now = Date.now()): string {
  return String(Math.floor(now / 1000));
}

export function requestPathWithQuery(request: Request): string {
  const url = new URL(request.url);
  return url.pathname + url.search;
}

export function signOutgoingRequest(params: {
  secret: string;
  method: string;
  pathWithQuery: string;
  rawBody: Buffer | string;
  timestamp?: string;
  nonce?: string;
}): { timestamp: string; nonce: string; signature: string } {
  const timestamp = params.timestamp ?? unixTimestampSeconds();
  const nonce = params.nonce ?? newNonce();
  const signingString = buildSigningString({
    timestamp,
    nonce,
    method: params.method.toUpperCase(),
    pathWithQuery: params.pathWithQuery,
    rawBody: params.rawBody,
  });
  return {
    timestamp,
    nonce,
    signature: signHmacSha256(params.secret, signingString),
  };
}

export function s2sHeaders(params: {
  serviceId: string;
  timestamp: string;
  nonce: string;
  signature: string;
  idempotencyKey?: string | null;
}): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-lcs-service-id": params.serviceId,
    "x-lcs-timestamp": params.timestamp,
    "x-lcs-nonce": params.nonce,
    "x-lcs-signature": params.signature,
  };
  if (params.idempotencyKey) {
    headers["idempotency-key"] = params.idempotencyKey;
  }
  return headers;
}

export type HmacVerifyFailure = "UNAUTHENTICATED" | "BAD_SIGNATURE" | "STALE_TIMESTAMP" | "INVALID_PAYLOAD";

export function verifyIncomingHmac(params: {
  secret: string;
  method: string;
  pathWithQuery: string;
  rawBody: Buffer;
  serviceId: string | null;
  expectedServiceId: string;
  timestampRaw: string | null;
  nonce: string | null;
  signature: string | null;
  nowSeconds?: number;
}): { ok: true } | { ok: false; code: HmacVerifyFailure } {
  if (params.rawBody.byteLength > HMAC_BODY_MAX_BYTES) {
    return { ok: false, code: "INVALID_PAYLOAD" };
  }
  if (!params.serviceId || !params.timestampRaw || !params.nonce || !params.signature) {
    return { ok: false, code: "UNAUTHENTICATED" };
  }
  if (params.serviceId !== params.expectedServiceId) {
    return { ok: false, code: "UNAUTHENTICATED" };
  }
  const timestamp = parseUnixTimestamp(params.timestampRaw);
  if (timestamp === null || !isTimestampFresh(timestamp, params.nowSeconds)) {
    return { ok: false, code: "STALE_TIMESTAMP" };
  }
  const signingString = buildSigningString({
    timestamp: params.timestampRaw,
    nonce: params.nonce,
    method: params.method.toUpperCase(),
    pathWithQuery: params.pathWithQuery,
    rawBody: params.rawBody,
  });
  if (!verifyHmacSha256(params.secret, signingString, params.signature)) {
    return { ok: false, code: "BAD_SIGNATURE" };
  }
  return { ok: true };
}
