import { describe, expect, it } from "vitest";

import {
  HMAC_BODY_MAX_BYTES,
  LCS_SERVICE_ID,
  buildSigningString,
  signHmacSha256,
  s2sHeaders,
  signOutgoingRequest,
  verifyHmacSha256,
  verifyIncomingHmac,
} from "./hmac";

const secret = "webhook-secret";

describe("LCS HMAC", () => {
  it("signs timestamp.nonce.METHOD.path.sha256hex(body) as lowercase hex", () => {
    const signed = signOutgoingRequest({
      secret,
      method: "post",
      pathWithQuery: "/api/integrations/lcs/webhooks",
      rawBody: '{"ok":true}',
      timestamp: "1700000000",
      nonce: "abc123",
    });
    const expected = signHmacSha256(
      secret,
      buildSigningString({
        timestamp: "1700000000",
        nonce: "abc123",
        method: "POST",
        pathWithQuery: "/api/integrations/lcs/webhooks",
        rawBody: '{"ok":true}',
      }),
    );
    expect(signed.signature).toBe(expected);
    expect(signed.signature).toMatch(/^[0-9a-f]+$/);
    expect(
      s2sHeaders({
        serviceId: LCS_SERVICE_ID,
        timestamp: "1700000000",
        nonce: "abc123",
        signature: signed.signature,
        idempotencyKey: "mutation-live-01",
      })["idempotency-key"],
    ).toBe("mutation-live-01");
    expect(verifyHmacSha256(secret, buildSigningString({
      timestamp: "1700000000",
      nonce: "abc123",
      method: "POST",
      pathWithQuery: "/api/integrations/lcs/webhooks",
      rawBody: '{"ok":true}',
    }), signed.signature)).toBe(true);
  });

  it("rejects a wrong signature, stale timestamp and oversized body", () => {
    const rawBody = Buffer.from("{}", "utf8");
    const now = 1_700_000_000;
    const good = signOutgoingRequest({
      secret,
      method: "POST",
      pathWithQuery: "/api/integrations/lcs/webhooks",
      rawBody,
      timestamp: String(now),
      nonce: "n1",
    });
    expect(
      verifyIncomingHmac({
        secret,
        method: "POST",
        pathWithQuery: "/api/integrations/lcs/webhooks",
        rawBody,
        serviceId: LCS_SERVICE_ID,
        expectedServiceId: LCS_SERVICE_ID,
        timestampRaw: String(now),
        nonce: "n1",
        signature: "deadbeef",
        nowSeconds: now,
      }).ok,
    ).toBe(false);
    expect(
      verifyIncomingHmac({
        secret,
        method: "POST",
        pathWithQuery: "/api/integrations/lcs/webhooks",
        rawBody,
        serviceId: LCS_SERVICE_ID,
        expectedServiceId: LCS_SERVICE_ID,
        timestampRaw: String(now - 400),
        nonce: "n1",
        signature: good.signature,
        nowSeconds: now,
      }),
    ).toEqual({ ok: false, code: "STALE_TIMESTAMP" });
    expect(
      verifyIncomingHmac({
        secret,
        method: "POST",
        pathWithQuery: "/api/integrations/lcs/webhooks",
        rawBody: Buffer.alloc(HMAC_BODY_MAX_BYTES + 1),
        serviceId: LCS_SERVICE_ID,
        expectedServiceId: LCS_SERVICE_ID,
        timestampRaw: String(now),
        nonce: "n1",
        signature: good.signature,
        nowSeconds: now,
      }),
    ).toEqual({ ok: false, code: "INVALID_PAYLOAD" });
  });
});
