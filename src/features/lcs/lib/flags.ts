/**
 * Helper unico dei flag LegaCalcioStudenti (PR A).
 * Accesi solo con valore esattamente "true" e URL/segreti necessari.
 * I flag si leggono da process.env (non da src/env.ts) così i test possono attivarli.
 *
 * Sincronizzazione:
 * - webhook POST /api/integrations/lcs/webhooks: rilettura S2S mirata (o pulizia erased/deleted)
 * - POST /api/admin/lcs/sync (solo ADMIN, same-origin): refresh completo delle competizioni mappate
 * - fan-tick: a LCS_SPORTS_SYNC_ENABLED accende il refresh LCS nel budget ESL al posto di ESL
 *
 * Timeout Lega 4s sugli eventi normali: match.* rilegge solo GET /matches/:id/live
 * (calendar incluso). GET player/match 404 non è transitorio: player → pulizia
 * come erased; match → soft-delete locale se esiste, altrimenti ignore. Niente 5xx.
 * Webhook di un tipo che dipende da un flag spento: 200 ignored (niente retry Lega).
 */

const DEFAULT_PERSONAL_DATA_TTL_SECONDS = 300;
const DEFAULT_SERVICE_ID = "leonessa-app";

function flag(name: string): boolean {
  return process.env[name] === "true";
}

function text(name: string): string | null {
  const value = process.env[name]?.trim();
  return value || null;
}

export function lcsBaseUrl(): string | null {
  return text("LCS_BASE_URL");
}

export function lcsS2sHmacSecret(): string | null {
  return text("LCS_S2S_HMAC_SECRET");
}

export function lcsWebhookHmacSecret(): string | null {
  return text("LCS_WEBHOOK_HMAC_SECRET");
}

export function lcsS2sServiceId(): string {
  return text("LCS_S2S_SERVICE_ID") ?? DEFAULT_SERVICE_ID;
}

export function lcsPersonalDataTtlMs(): number {
  const raw = text("LCS_PERSONAL_DATA_TTL_SECONDS");
  if (!raw) return DEFAULT_PERSONAL_DATA_TTL_SECONDS * 1000;
  const seconds = Number.parseInt(raw, 10);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return DEFAULT_PERSONAL_DATA_TTL_SECONDS * 1000;
  }
  return seconds * 1000;
}

function s2sReady(): boolean {
  return Boolean(lcsBaseUrl() && lcsS2sHmacSecret());
}

export function isLcsSportsSyncEnabled(): boolean {
  return flag("LCS_SPORTS_SYNC_ENABLED") && s2sReady();
}

export function isLcsRosterS2SEnabled(): boolean {
  return flag("LCS_ROSTER_S2S_ENABLED") && s2sReady();
}

export function isLcsFantasyS2SEnabled(): boolean {
  return flag("LCS_FANTASY_S2S_ENABLED") && s2sReady();
}

export function isLcsStaffLiveS2SEnabled(): boolean {
  return flag("LCS_STAFF_LIVE_S2S_ENABLED") && s2sReady();
}

export function isLcsLiveCommandsEnabled(): boolean {
  return flag("LCS_LIVE_COMMANDS_ENABLED") && s2sReady();
}

export function isLcsWebhookEnabled(): boolean {
  return flag("LCS_WEBHOOK_ENABLED") && Boolean(lcsWebhookHmacSecret());
}

/** Raggruppamento Fantasy su giornate LCS: locale, non richiede segreti S2S. */
export function isLcsMatchdayGroupingEnabled(): boolean {
  return flag("LCS_MATCHDAY_GROUPING_ENABLED");
}

export function lcsFlagSnapshot() {
  return {
    sportsSync: isLcsSportsSyncEnabled(),
    rosterS2S: isLcsRosterS2SEnabled(),
    fantasyS2S: isLcsFantasyS2SEnabled(),
    staffLiveS2S: isLcsStaffLiveS2SEnabled(),
    liveCommands: isLcsLiveCommandsEnabled(),
    webhook: isLcsWebhookEnabled(),
    matchdayGrouping: isLcsMatchdayGroupingEnabled(),
    baseUrlConfigured: Boolean(lcsBaseUrl()),
    s2sSecretConfigured: Boolean(lcsS2sHmacSecret()),
    webhookSecretConfigured: Boolean(lcsWebhookHmacSecret()),
  };
}
