const DIRECT_URL_ENV_KEYS = [
  "DATABASE_URL_UNPOOLED",
  "DIRECT_URL",
  "POSTGRES_URL_NON_POOLING",
];

function firstDefined(env, keys) {
  for (const key of keys) {
    const value = env[key];
    if (typeof value === "string" && value.trim() !== "") {
      return { key, value: value.trim() };
    }
  }
  return undefined;
}

/**
 * Picks the database URL for `prisma migrate deploy` without logging secrets.
 *
 * @param {NodeJS.ProcessEnv | Record<string, string | undefined>} env
 * @returns {{ url: string | undefined, usedDirectHost: boolean }}
 */
export function selectMigrateDatabaseUrl(env = process.env) {
  const dedicated = firstDefined(env, DIRECT_URL_ENV_KEYS);
  const fallback = firstDefined(env, ["DATABASE_URL"]);
  const chosen = dedicated ?? fallback;

  if (!chosen) {
    return { url: undefined, usedDirectHost: false };
  }

  try {
    const parsed = new URL(chosen.value);
    if (parsed.hostname.includes("-pooler")) {
      parsed.hostname = parsed.hostname.replaceAll("-pooler", "");
      return { url: parsed.toString(), usedDirectHost: true };
    }
    return { url: chosen.value, usedDirectHost: Boolean(dedicated) };
  } catch {
    return { url: chosen.value, usedDirectHost: Boolean(dedicated) };
  }
}
