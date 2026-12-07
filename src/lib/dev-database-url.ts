const DEVELOPMENT_DATABASE_REFUSAL =
  "Refusing to start: in development DATABASE_URL must point at localhost or 127.0.0.1.";

const LOCAL_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1"]);

function assertLocalHost(hostname: string): void {
  if (!LOCAL_DATABASE_HOSTS.has(hostname.toLowerCase())) {
    throw new Error(DEVELOPMENT_DATABASE_REFUSAL);
  }
}

function assertLocalHostList(value: string | null, allowLocalhostName: boolean): void {
  if (value === null) return;

  const hosts = value
    .split(",")
    .map((host) => host.trim())
    .filter((host) => host.length > 0);

  if (hosts.length === 0) {
    throw new Error(DEVELOPMENT_DATABASE_REFUSAL);
  }

  for (const host of hosts) {
    const normalized = host.toLowerCase();
    if (normalized === "127.0.0.1") continue;
    if (allowLocalhostName && normalized === "localhost") continue;
    throw new Error(DEVELOPMENT_DATABASE_REFUSAL);
  }
}

/**
 * In development the app may talk only to a loopback Postgres.
 * Production and test keep their own DATABASE_URL, including managed hosts.
 * The thrown message never includes the connection string.
 */
export function assertDevelopmentDatabaseUrl(
  databaseUrl: string,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): void {
  if (nodeEnv !== "development") return;

  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error(DEVELOPMENT_DATABASE_REFUSAL);
  }

  assertLocalHost(url.hostname);
  assertLocalHostList(url.searchParams.get("host"), true);
  assertLocalHostList(url.searchParams.get("hostaddr"), false);
}
