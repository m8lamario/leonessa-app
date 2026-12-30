import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./nonce-store", () => ({
  rememberReplayNonce: vi.fn(async () => "ok"),
  findProcessedWebhook: vi.fn(async () => null),
  markWebhookProcessed: vi.fn(async () => "created"),
}));

vi.mock("./sync-service", () => ({
  reReadCompetitionSchedule: vi.fn(async () => ({})),
  reReadLcsMatch: vi.fn(async () => ({})),
  reReadCompetitionRoster: vi.fn(async () => ({})),
  applyVisibilityWebhook: vi.fn(async () => ({ ok: true, ignored: false })),
  eraseLcsPlayer: vi.fn(async () => ({ ok: true })),
  softDeleteLcsMatch: vi.fn(async () => ({ ok: true })),
}));

import {
  LCS_SERVICE_ID,
  signOutgoingRequest,
  s2sHeaders,
} from "@/features/lcs/lib/hmac";

import { findProcessedWebhook, markWebhookProcessed, rememberReplayNonce } from "./nonce-store";
import { applyVisibilityWebhook, eraseLcsPlayer, reReadCompetitionRoster, reReadLcsMatch } from "./sync-service";
import { handleLcsWebhookRequest } from "./webhook-service";

const secret = "hook-secret";
const original: Record<string, string | undefined> = {};

function signedRequest(body: string, extraHeaders?: Record<string, string>) {
  const path = "/api/integrations/lcs/webhooks";
  const signed = signOutgoingRequest({
    secret,
    method: "POST",
    pathWithQuery: path,
    rawBody: body,
  });
  return new Request(`https://app.example${path}`, {
    method: "POST",
    headers: {
      ...s2sHeaders({
        serviceId: LCS_SERVICE_ID,
        timestamp: signed.timestamp,
        nonce: signed.nonce,
        signature: signed.signature,
      }),
      ...extraHeaders,
    },
    body,
  });
}

beforeEach(() => {
  original.LCS_WEBHOOK_ENABLED = process.env.LCS_WEBHOOK_ENABLED;
  original.LCS_WEBHOOK_HMAC_SECRET = process.env.LCS_WEBHOOK_HMAC_SECRET;
  original.LCS_SPORTS_SYNC_ENABLED = process.env.LCS_SPORTS_SYNC_ENABLED;
  original.LCS_ROSTER_S2S_ENABLED = process.env.LCS_ROSTER_S2S_ENABLED;
  original.LCS_BASE_URL = process.env.LCS_BASE_URL;
  original.LCS_S2S_HMAC_SECRET = process.env.LCS_S2S_HMAC_SECRET;
  process.env.LCS_WEBHOOK_ENABLED = "true";
  process.env.LCS_WEBHOOK_HMAC_SECRET = secret;
  process.env.LCS_SPORTS_SYNC_ENABLED = "true";
  process.env.LCS_ROSTER_S2S_ENABLED = "true";
  process.env.LCS_BASE_URL = "https://lega.example";
  process.env.LCS_S2S_HMAC_SECRET = "s2s-secret";
  vi.mocked(rememberReplayNonce).mockReset();
  vi.mocked(findProcessedWebhook).mockReset();
  vi.mocked(markWebhookProcessed).mockReset();
  vi.mocked(reReadLcsMatch).mockReset();
  vi.mocked(applyVisibilityWebhook).mockReset();
  vi.mocked(eraseLcsPlayer).mockReset();
  vi.mocked(reReadCompetitionRoster).mockReset();
  vi.mocked(rememberReplayNonce).mockResolvedValue("ok");
  vi.mocked(findProcessedWebhook).mockResolvedValue(null);
  vi.mocked(markWebhookProcessed).mockResolvedValue("created");
  vi.mocked(reReadLcsMatch).mockResolvedValue({} as never);
  vi.mocked(applyVisibilityWebhook).mockResolvedValue({ ok: true, ignored: false });
  vi.mocked(eraseLcsPlayer).mockResolvedValue({ ok: true, missing: false });
  vi.mocked(reReadCompetitionRoster).mockResolvedValue({} as never);
});

afterEach(() => {
  for (const [key, value] of Object.entries(original)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("LCS webhook receiver", () => {
  it("returns 404 when the flag is off and does not verify the body", async () => {
    process.env.LCS_WEBHOOK_ENABLED = "false";
    const response = await handleLcsWebhookRequest(signedRequest("{}"));
    expect(response.status).toBe(404);
    expect(rememberReplayNonce).not.toHaveBeenCalled();
  });

  it("rejects a bad signature", async () => {
    const request = signedRequest(`{"eventId":"e1","type":"match.event"}`);
    request.headers.set("x-lcs-signature", "ab");
    const response = await handleLcsWebhookRequest(request);
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: { code: "BAD_SIGNATURE" } });
  });

  it("rejects a stale timestamp", async () => {
    const body = `{"eventId":"stale","type":"match.event","data":{"matchId":"m1"}}`;
    const path = "/api/integrations/lcs/webhooks";
    const signed = signOutgoingRequest({
      secret,
      method: "POST",
      pathWithQuery: path,
      rawBody: body,
      timestamp: String(Math.floor(Date.now() / 1000) - 400),
    });
    const request = new Request(`https://app.example${path}`, {
      method: "POST",
      headers: s2sHeaders({
        serviceId: LCS_SERVICE_ID,
        timestamp: signed.timestamp,
        nonce: signed.nonce,
        signature: signed.signature,
      }),
      body,
    });
    const response = await handleLcsWebhookRequest(request);
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: { code: "STALE_TIMESTAMP" } });
    expect(rememberReplayNonce).not.toHaveBeenCalled();
  });

  it("returns 200 ignored for unknown types without re-reading", async () => {
    const response = await handleLcsWebhookRequest(
      signedRequest(`{"eventId":"u1","type":"something.unknown"}`),
    );
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, ignored: true });
    expect(reReadLcsMatch).not.toHaveBeenCalled();
    expect(markWebhookProcessed).toHaveBeenCalledWith(expect.objectContaining({ eventId: "u1" }));
  });

  it("rejects a replayed nonce", async () => {
    vi.mocked(rememberReplayNonce).mockResolvedValue("replay");
    const response = await handleLcsWebhookRequest(
      signedRequest(`{"eventId":"e1","type":"match.event","data":{"matchId":"m1"}}`),
    );
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: { code: "REPLAY_NONCE" } });
  });

  it("returns 200 duplicate without re-reading when eventId is already processed", async () => {
    vi.mocked(findProcessedWebhook).mockResolvedValue({ eventId: "e1", kind: "match.event" });
    const response = await handleLcsWebhookRequest(
      signedRequest(`{"eventId":"e1","type":"match.event","data":{"matchId":"m1"}}`),
    );
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, duplicate: true });
    expect(reReadLcsMatch).not.toHaveBeenCalled();
  });

  it("returns 5xx and does not mark the event when the re-read fails", async () => {
    vi.mocked(reReadLcsMatch).mockRejectedValue(new Error("lega down"));
    const response = await handleLcsWebhookRequest(
      signedRequest(`{"eventId":"e2","type":"match.finished","data":{"matchId":"m1"}}`),
    );
    expect(response.status).toBe(500);
    expect(markWebhookProcessed).not.toHaveBeenCalled();
  });

  it("marks the event only after a successful re-read", async () => {
    const response = await handleLcsWebhookRequest(
      signedRequest(`{"eventId":"e3","type":"match.event","data":{"matchId":"m9"}}`),
    );
    expect(response.status).toBe(200);
    expect(reReadLcsMatch).toHaveBeenCalledWith("m9");
    expect(markWebhookProcessed).toHaveBeenCalledWith(expect.objectContaining({ eventId: "e3" }));
  });

  it("refreshes visibility without erasing the player", async () => {
    const response = await handleLcsWebhookRequest(
      signedRequest(
        `{"eventId":"v1","type":"player.visibility_updated","data":{"playerId":"p1","version":4}}`,
      ),
    );
    expect(response.status).toBe(200);
    expect(applyVisibilityWebhook).toHaveBeenCalledWith("p1", 4);
    expect(eraseLcsPlayer).not.toHaveBeenCalled();
    expect(markWebhookProcessed).toHaveBeenCalledWith(expect.objectContaining({ eventId: "v1" }));
  });

  it("returns 200 ignored for match events when sports sync is off", async () => {
    process.env.LCS_SPORTS_SYNC_ENABLED = "false";
    const response = await handleLcsWebhookRequest(
      signedRequest(`{"eventId":"off1","type":"match.event","data":{"matchId":"m1"}}`),
    );
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, ignored: true });
    expect(reReadLcsMatch).not.toHaveBeenCalled();
    expect(markWebhookProcessed).toHaveBeenCalledWith(expect.objectContaining({ eventId: "off1" }));
  });

  it("returns 200 ignored for roster.updated when the roster flag is off", async () => {
    process.env.LCS_ROSTER_S2S_ENABLED = "false";
    const response = await handleLcsWebhookRequest(
      signedRequest(`{"eventId":"off2","type":"roster.updated","competitionId":"c1"}`),
    );
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, ignored: true });
    expect(reReadCompetitionRoster).not.toHaveBeenCalled();
  });

  it("ignores visibility updates for players that were never imported", async () => {
    vi.mocked(applyVisibilityWebhook).mockResolvedValue({ ok: true, ignored: true });
    const response = await handleLcsWebhookRequest(
      signedRequest(
        `{"eventId":"v2","type":"player.visibility_updated","data":{"playerId":"p-missing"}}`,
      ),
    );
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, ignored: true });
  });

  it("erases on player.erased", async () => {
    const response = await handleLcsWebhookRequest(
      signedRequest(`{"eventId":"er1","type":"player.erased","data":{"playerId":"p1","version":5}}`),
    );
    expect(response.status).toBe(200);
    expect(eraseLcsPlayer).toHaveBeenCalledWith("p1", 5);
    expect(applyVisibilityWebhook).not.toHaveBeenCalled();
  });
});
