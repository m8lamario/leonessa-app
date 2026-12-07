const LOCAL_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1"]);

export const LOCAL_DATABASE_REFUSAL = "Rifiuto: DATABASE_URL deve puntare a localhost o 127.0.0.1.";

export const PRODUCTION_REFUSAL =
  "Rifiuto: lo script degli account di sviluppo non gira in produzione.";

export const SHORT_PASSWORD_REFUSAL =
  "Rifiuto: la password degli account di sviluppo deve avere almeno 12 caratteri.";

const MIN_PASSWORD_LENGTH = 12;

function assertLocalHost(hostname) {
  if (!LOCAL_DATABASE_HOSTS.has(hostname.toLowerCase())) {
    throw new Error(LOCAL_DATABASE_REFUSAL);
  }
}

function assertLocalHostList(value, allowLocalhostName) {
  if (value === null) return;

  const hosts = value
    .split(",")
    .map((host) => host.trim())
    .filter((host) => host.length > 0);

  if (hosts.length === 0) {
    throw new Error(LOCAL_DATABASE_REFUSAL);
  }

  for (const host of hosts) {
    const normalized = host.toLowerCase();
    if (normalized === "127.0.0.1") continue;
    if (allowLocalhostName && normalized === "localhost") continue;
    throw new Error(LOCAL_DATABASE_REFUSAL);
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

export function assertLocalDatabaseUrl(url) {
  if (typeof url !== "string" || url.trim() === "") {
    throw new Error(LOCAL_DATABASE_REFUSAL);
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(LOCAL_DATABASE_REFUSAL);
  }

  assertLocalHost(parsed.hostname);
  assertLocalHostList(parsed.searchParams.get("host"), true);
  assertLocalHostList(parsed.searchParams.get("hostaddr"), false);
}

export function assertPasswordLength(password) {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(SHORT_PASSWORD_REFUSAL);
  }
}
