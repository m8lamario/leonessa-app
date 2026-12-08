const LOCAL_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1"]);
const NEON_HOST_SUFFIX = ".neon.tech";
const PRODUCTION_NEON_ENDPOINT_PREFIX = "ep-wispy-resonance-bgynceqm";

export const LOCAL_DATABASE_REFUSAL = "Rifiuto: DATABASE_URL deve puntare a localhost o 127.0.0.1.";

export const PRODUCTION_REFUSAL =
  "Rifiuto: lo script degli account di sviluppo non gira in produzione.";

export const SHORT_PASSWORD_REFUSAL =
  "Rifiuto: la password degli account di sviluppo deve avere almeno 12 caratteri.";

const MIN_PASSWORD_LENGTH = 12;

function firstLabel(hostname) {
  const dot = hostname.indexOf(".");
  return dot === -1 ? hostname : hostname.slice(0, dot);
}

function isForbiddenProductionNeonHost(hostname) {
  return firstLabel(hostname).startsWith(PRODUCTION_NEON_ENDPOINT_PREFIX);
}

function resolveAllowedNeonHost(allowedDbHost) {
  if (typeof allowedDbHost !== "string") return null;
  const normalized = allowedDbHost.trim().toLowerCase();
  if (!normalized.endsWith(NEON_HOST_SUFFIX)) return null;
  return normalized;
}

function assertAllowedHost(hostname, allowedNeonHost, allowLocalhostName) {
  const normalized = hostname.toLowerCase();

  if (isForbiddenProductionNeonHost(normalized)) {
    throw new Error(LOCAL_DATABASE_REFUSAL);
  }

  if (LOCAL_DATABASE_HOSTS.has(normalized)) {
    if (normalized === "127.0.0.1") return;
    if (allowLocalhostName) return;
    throw new Error(LOCAL_DATABASE_REFUSAL);
  }

  if (allowedNeonHost !== null && normalized === allowedNeonHost) return;

  throw new Error(LOCAL_DATABASE_REFUSAL);
}

function assertAllowedHostList(value, allowedNeonHost, allowLocalhostName) {
  if (value === null) return;

  const hosts = value
    .split(",")
    .map((host) => host.trim())
    .filter((host) => host.length > 0);

  if (hosts.length === 0) {
    throw new Error(LOCAL_DATABASE_REFUSAL);
  }

  for (const host of hosts) {
    assertAllowedHost(host, allowedNeonHost, allowLocalhostName);
  }
}

/**
 * Fail-closed: NODE_ENV production (trim, case-insensitive) and any VERCEL_ENV
 * other than empty / development.
 */
export function assertNotProduction(nodeEnv, vercelEnv) {
  const node = typeof nodeEnv === "string" ? nodeEnv.trim().toLowerCase() : "";
  if (node === "production") {
    throw new Error(PRODUCTION_REFUSAL);
  }

  const vercel = typeof vercelEnv === "string" ? vercelEnv.trim() : "";
  if (vercel !== "" && vercel.toLowerCase() !== "development") {
    throw new Error(PRODUCTION_REFUSAL);
  }
}

/**
 * Accepts loopback hosts always. A non-local host is accepted only when it
 * matches `allowedDbHost` exactly (case-insensitive) and that value ends with
 * `.neon.tech`. Defaults to `process.env.DEV_ACCOUNTS_ALLOWED_DB_HOST`.
 */
export function assertLocalDatabaseUrl(
  url,
  allowedDbHost = process.env.DEV_ACCOUNTS_ALLOWED_DB_HOST,
) {
  if (typeof url !== "string" || url.trim() === "") {
    throw new Error(LOCAL_DATABASE_REFUSAL);
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(LOCAL_DATABASE_REFUSAL);
  }

  const allowedNeonHost = resolveAllowedNeonHost(allowedDbHost);
  assertAllowedHost(parsed.hostname, allowedNeonHost, true);
  assertAllowedHostList(parsed.searchParams.get("host"), allowedNeonHost, true);
  assertAllowedHostList(parsed.searchParams.get("hostaddr"), allowedNeonHost, false);
}

export function assertPasswordLength(password) {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(SHORT_PASSWORD_REFUSAL);
  }
}
