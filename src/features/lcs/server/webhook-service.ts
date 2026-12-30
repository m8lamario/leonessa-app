import "server-only";

import {
  HMAC_BODY_MAX_BYTES,
  LCS_SERVICE_ID,
  requestPathWithQuery,
  verifyIncomingHmac,
} from "@/features/lcs/lib/hmac";
import {
  isLcsRosterS2SEnabled,
  isLcsSportsSyncEnabled,
  isLcsWebhookEnabled,
  lcsWebhookHmacSecret,
} from "@/features/lcs/lib/flags";
import { LCS_WEBHOOK_TYPES, type LcsWebhookEnvelope } from "@/features/lcs/lib/types";
import { logger } from "@/lib/logger";

import { findProcessedWebhook, markWebhookProcessed, rememberReplayNonce } from "./nonce-store";
import {
  applyVisibilityWebhook,
  eraseLcsPlayer,
  reReadCompetitionRoster,
  reReadCompetitionSchedule,
  reReadLcsMatch,
  softDeleteLcsMatch,
} from "./sync-service";

export type WebhookHandleResult = {
  status: number;
  body: Record<string, unknown>;
};

function jsonResult(status: number, body: Record<string, unknown>): WebhookHandleResult {
  return { status, body };
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

async function processEnvelope(envelope: LcsWebhookEnvelope) {
  const type = envelope.type;
  const data = envelope.data ?? {};
  const competitionId = asString(envelope.competitionId) ?? asString(data.competitionId);
  const matchId = asString(data.matchId) ?? asString(data.externalMatchId);
  const playerId = asString(data.playerId);

  switch (type) {
    case "schedule.updated":
    case "matchday.closed":
      if (!isLcsSportsSyncEnabled()) return "ignored" as const;
      if (!competitionId) throw new Error("missing competitionId");
      await reReadCompetitionSchedule(competitionId);
      return;
    case "match.started":
    case "match.event":
    case "match.status":
    case "match.finished":
      if (!isLcsSportsSyncEnabled()) return "ignored" as const;
      if (!matchId) throw new Error("missing matchId");
      await reReadLcsMatch(matchId);
      return;
    case "match.deleted":
      if (!matchId) throw new Error("missing matchId");
      await softDeleteLcsMatch(matchId);
      return;
    case "competition.deleted":
    case "competition.unpublished":
      logger.warn({ type }, "LCS competition removed or unpublished; local edition kept");
      return;
    case "roster.updated":
      if (!isLcsRosterS2SEnabled()) return "ignored" as const;
      if (!competitionId) throw new Error("missing competitionId");
      await reReadCompetitionRoster(competitionId);
      return;
    case "player.visibility_updated": {
      if (!playerId) throw new Error("missing playerId");
      const result = await applyVisibilityWebhook(playerId, asNumber(data.version));
      if ("ignored" in result && result.ignored) return "ignored" as const;
      return;
    }
    case "player.erased":
      if (!playerId) throw new Error("missing playerId");
      await eraseLcsPlayer(playerId, asNumber(data.version));
      return;
    default:
      return "unknown" as const;
  }
}

export async function handleLcsWebhookRequest(request: Request): Promise<WebhookHandleResult> {
  if (!isLcsWebhookEnabled()) {
    return jsonResult(404, { error: { code: "NOT_FOUND" } });
  }
  const secret = lcsWebhookHmacSecret();
  if (!secret) {
    return jsonResult(404, { error: { code: "NOT_FOUND" } });
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength && Number.parseInt(contentLength, 10) > HMAC_BODY_MAX_BYTES) {
    return jsonResult(400, { error: { code: "INVALID_PAYLOAD" } });
  }

  const rawBody = Buffer.from(await request.arrayBuffer());
  const verified = verifyIncomingHmac({
    secret,
    method: request.method,
    pathWithQuery: requestPathWithQuery(request),
    rawBody,
    serviceId: request.headers.get("x-lcs-service-id"),
    expectedServiceId: LCS_SERVICE_ID,
    timestampRaw: request.headers.get("x-lcs-timestamp"),
    nonce: request.headers.get("x-lcs-nonce"),
    signature: request.headers.get("x-lcs-signature"),
  });
  if (!verified.ok) {
    return jsonResult(verified.code === "INVALID_PAYLOAD" ? 400 : 401, { error: { code: verified.code } });
  }

  const nonce = request.headers.get("x-lcs-nonce")!;
  const nonceResult = await rememberReplayNonce(nonce, "webhook");
  if (nonceResult === "replay") {
    return jsonResult(401, { error: { code: "REPLAY_NONCE" } });
  }

  let envelope: LcsWebhookEnvelope;
  try {
    envelope = JSON.parse(rawBody.toString("utf8")) as LcsWebhookEnvelope;
  } catch {
    return jsonResult(400, { error: { code: "INVALID_PAYLOAD" } });
  }
  if (!envelope?.eventId || !envelope.type) {
    return jsonResult(400, { error: { code: "INVALID_PAYLOAD" } });
  }

  const already = await findProcessedWebhook(envelope.eventId);
  if (already) {
    return jsonResult(200, { ok: true, duplicate: true });
  }

  const known = (LCS_WEBHOOK_TYPES as readonly string[]).includes(envelope.type);
  if (!known) {
    await markWebhookProcessed({
      eventId: envelope.eventId,
      source: LCS_SERVICE_ID,
      kind: envelope.type,
      aggregateId: asString(envelope.competitionId),
      sourceVersion: envelope.sourceVersion ?? null,
    });
    return jsonResult(200, { ok: true, ignored: true });
  }

  try {
    const outcome = await processEnvelope(envelope);
    if (outcome === "unknown" || outcome === "ignored") {
      await markWebhookProcessed({
        eventId: envelope.eventId,
        source: LCS_SERVICE_ID,
        kind: envelope.type,
        aggregateId: asString(envelope.competitionId) ?? asString(envelope.data?.matchId) ?? asString(envelope.data?.playerId),
        sourceVersion: envelope.sourceVersion ?? null,
      });
      return jsonResult(200, { ok: true, ignored: true });
    }
  } catch (error) {
    logger.error({ err: error, type: envelope.type }, "LCS webhook re-read failed");
    return jsonResult(500, { error: { code: "INTERNAL_ERROR" } });
  }

  const marked = await markWebhookProcessed({
    eventId: envelope.eventId,
    source: LCS_SERVICE_ID,
    kind: envelope.type,
    aggregateId: asString(envelope.competitionId) ?? asString(envelope.data?.matchId) ?? asString(envelope.data?.playerId),
    sourceVersion: envelope.sourceVersion ?? null,
  });
  return jsonResult(200, { ok: true, duplicate: marked === "duplicate" });
}
