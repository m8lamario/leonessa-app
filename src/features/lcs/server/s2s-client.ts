import "server-only";

import {
  HMAC_BODY_MAX_BYTES,
  signOutgoingRequest,
  s2sHeaders,
} from "@/features/lcs/lib/hmac";
import {
  isLcsFantasyS2SEnabled,
  isLcsLiveCommandsEnabled,
  isLcsRosterS2SEnabled,
  isLcsSportsSyncEnabled,
  isLcsStaffLiveS2SEnabled,
  lcsBaseUrl,
  lcsS2sHmacSecret,
  lcsS2sServiceId,
} from "@/features/lcs/lib/flags";
import { rosterPlayersFromPage } from "@/features/lcs/lib/roster-page";
import type {
  LcsCompetition,
  LcsFantasyEvent,
  LcsFantasyRosterPlayer,
  LcsLiveCommandKind,
  LcsLiveCommandResult,
  LcsLiveSnapshot,
  LcsMatch,
  LcsMatchday,
  LcsRosterPlayer,
  LcsStaffAuthorize,
  LcsStaffRosterPlayer,
} from "@/features/lcs/lib/types";
import { logger } from "@/lib/logger";

import { LcsS2SError, lcsErrorFromResponse } from "./s2s-errors";

const DEFAULT_TIMEOUT_MS = 10_000;
const LIVE_COMMAND_TIMEOUT_MS = 15_000;

type Query = Record<string, string | number | undefined | null>;

function assertS2sConfig() {
  const baseUrl = lcsBaseUrl();
  const secret = lcsS2sHmacSecret();
  if (!baseUrl || !secret) {
    throw new LcsS2SError("INTEGRATION_MISCONFIGURED");
  }
  return { baseUrl: baseUrl.replace(/\/$/, ""), secret };
}

function encodeQuery(query?: Query): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const encoded = params.toString();
  return encoded ? `?${encoded}` : "";
}

async function lcsFetch<T>(params: {
  method: "GET" | "POST";
  path: string;
  query?: Query;
  body?: unknown;
  timeoutMs?: number;
  enabled: boolean;
  idempotencyKey?: string | null;
}): Promise<T> {
  if (!params.enabled) {
    throw new LcsS2SError("INTEGRATION_DISABLED");
  }
  const { baseUrl, secret } = assertS2sConfig();
  const pathWithQuery = `${params.path}${encodeQuery(params.query)}`;
  const rawBody =
    params.method === "GET" || params.body === undefined ? "" : JSON.stringify(params.body);
  if (Buffer.byteLength(rawBody, "utf8") > HMAC_BODY_MAX_BYTES) {
    throw new LcsS2SError("INVALID_PAYLOAD");
  }
  const signed = signOutgoingRequest({
    secret,
    method: params.method,
    pathWithQuery,
    rawBody,
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl}${pathWithQuery}`, {
      method: params.method,
      headers: s2sHeaders({
        serviceId: lcsS2sServiceId(),
        timestamp: signed.timestamp,
        nonce: signed.nonce,
        signature: signed.signature,
        idempotencyKey: params.idempotencyKey,
      }),
      body: params.method === "GET" ? undefined : rawBody,
      cache: "no-store",
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) {
      logger.warn({ status: response.status, path: params.path }, "LCS S2S request failed");
      throw lcsErrorFromResponse(response.status, text);
    }
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  } catch (error) {
    if (error instanceof LcsS2SError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new LcsS2SError("TIMEOUT");
    }
    logger.warn({ path: params.path }, "LCS S2S network error");
    throw new LcsS2SError("NETWORK");
  } finally {
    clearTimeout(timer);
  }
}

export async function lcsListCompetitions(): Promise<LcsCompetition[]> {
  return lcsFetch({
    method: "GET",
    path: "/api/v1/competitions",
    enabled: isLcsSportsSyncEnabled(),
  });
}

export async function lcsListMatchdays(competitionId: string, updatedSince?: string | null) {
  return lcsFetch<LcsMatchday[]>({
    method: "GET",
    path: `/api/v1/competitions/${competitionId}/matchdays`,
    query: { updatedSince: updatedSince ?? undefined },
    enabled: isLcsSportsSyncEnabled(),
  });
}

export async function lcsListMatches(competitionId: string, updatedSince?: string | null) {
  return lcsFetch<LcsMatch[]>({
    method: "GET",
    path: `/api/v1/competitions/${competitionId}/matches`,
    query: { updatedSince: updatedSince ?? undefined },
    enabled: isLcsSportsSyncEnabled(),
  });
}

export async function lcsGetMatch(matchId: string) {
  return lcsFetch<LcsMatch>({
    method: "GET",
    path: `/api/v1/matches/${matchId}`,
    enabled: isLcsSportsSyncEnabled(),
  });
}

export async function lcsGetMatchLive(matchId: string) {
  return lcsFetch<LcsLiveSnapshot>({
    method: "GET",
    path: `/api/v1/matches/${matchId}/live`,
    enabled: isLcsSportsSyncEnabled() || isLcsLiveCommandsEnabled() || isLcsStaffLiveS2SEnabled(),
  });
}

export async function lcsListRosterPage(competitionId: string, cursor?: string | null, limit = 100) {
  return lcsFetch<{
    players?: LcsRosterPlayer[];
    items?: LcsRosterPlayer[];
    nextCursor?: string | null;
  }>({
    method: "GET",
    path: `/api/v1/competitions/${competitionId}/roster`,
    query: { cursor: cursor ?? undefined, limit },
    enabled: isLcsRosterS2SEnabled(),
  });
}

export async function lcsGetPlayer(playerId: string) {
  return lcsFetch<LcsRosterPlayer>({
    method: "GET",
    path: `/api/v1/players/${playerId}`,
    enabled: isLcsRosterS2SEnabled(),
  });
}

export async function lcsListFantasyRoster(competitionId: string, cursor?: string | null) {
  return lcsFetch<{
    competitionId: string;
    players: LcsFantasyRosterPlayer[];
    nextCursor?: string | null;
  }>({
    method: "GET",
    path: `/api/v1/fantasy/competitions/${competitionId}/roster`,
    query: { cursor: cursor ?? undefined },
    enabled: isLcsFantasyS2SEnabled(),
  });
}

export async function lcsListFantasyEvents(matchId: string) {
  return lcsFetch<{ matchId: string; events: LcsFantasyEvent[] }>({
    method: "GET",
    path: `/api/v1/fantasy/matches/${matchId}/events`,
    enabled: isLcsFantasyS2SEnabled(),
  });
}

export async function lcsStaffAuthorize(matchId: string, leonessaStaffId: string) {
  return lcsFetch<LcsStaffAuthorize>({
    method: "POST",
    path: `/api/v1/staff/matches/${matchId}/authorize`,
    body: { leonessaStaffId },
    enabled: isLcsStaffLiveS2SEnabled(),
  });
}

export async function lcsStaffRoster(matchId: string, leonessaStaffId: string) {
  return lcsFetch<{
    matchId: string;
    competitionId: string;
    players: LcsStaffRosterPlayer[];
  }>({
    method: "POST",
    path: `/api/v1/staff/matches/${matchId}/roster`,
    body: { leonessaStaffId },
    enabled: isLcsStaffLiveS2SEnabled(),
  });
}

export async function lcsPostLiveCommand(input: {
  clientMutationId: string;
  matchId: string;
  expectedVersion: number;
  kind: LcsLiveCommandKind;
  payload?: Record<string, unknown>;
  leonessaStaffId: string;
}) {
  return lcsFetch<LcsLiveCommandResult>({
    method: "POST",
    path: "/api/v1/live/commands",
    body: {
      clientMutationId: input.clientMutationId,
      matchId: input.matchId,
      expectedVersion: input.expectedVersion,
      kind: input.kind,
      payload: input.payload,
      actor: { leonessaStaffId: input.leonessaStaffId },
    },
    idempotencyKey: input.clientMutationId,
    timeoutMs: LIVE_COMMAND_TIMEOUT_MS,
    enabled: isLcsLiveCommandsEnabled(),
  });
}

export async function lcsListAllRoster(competitionId: string): Promise<LcsRosterPlayer[]> {
  const players: LcsRosterPlayer[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await lcsListRosterPage(competitionId, cursor);
    let batch: LcsRosterPlayer[];
    try {
      batch = rosterPlayersFromPage(page);
    } catch {
      throw new LcsS2SError("INVALID_PAYLOAD", "LCS roster page missing players/items array");
    }
    players.push(...batch);
    cursor = page.nextCursor ?? null;
  } while (cursor);
  return players;
}
