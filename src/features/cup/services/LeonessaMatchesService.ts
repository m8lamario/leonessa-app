import "server-only";

import { env } from "@/env";
import { isDevFallbackContext, shouldUseDevFallback } from "@/lib/dev-fallbacks";
import { logger } from "@/lib/logger";

import eslDevFixture from "../fixtures/esl-matches.dev.json";
import type { Match } from "../types";
import { getMockMatches, isEslMatchPayload, mapEslMatches } from "../utils";

export const ESL_MATCHES_API_URL = "https://api.estudentsleague.com/matches/?format=json";
export const ESL_FETCH_TIMEOUT_MS = 20_000;
export const ESL_FETCH_RETRY_DELAY_MS = 1_000;
export const ESL_FETCH_MAX_ATTEMPTS = 2;

export type GetMatchesOptions = {
  useFallback?: boolean;
  useFixtureFlag?: string;
  nodeEnv?: string;
  vercelEnv?: string;
};

export function loadEslDevFixture(): Match[] {
  if (!isEslMatchPayload(eslDevFixture)) {
    throw new Error("ESL dev fixture has an unsupported shape");
  }

  const matches = mapEslMatches(eslDevFixture);
  if (matches.length === 0) {
    throw new Error("ESL dev fixture produced no Leonessa Cup matches");
  }

  return matches;
}

function logEslFixture(reason: "flag" | "fetch-failed"): void {
  logger.info({ reason, source: "esl-matches.dev.json" }, "ESL fixture usata in sviluppo");
}

const RETRIABLE_NETWORK_CODES = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
]);

export function resolveEslFetchTimeoutMs(
  raw: string | undefined = process.env.ESL_FETCH_TIMEOUT_MS,
): number {
  if (raw == null || raw.trim() === "") {
    return ESL_FETCH_TIMEOUT_MS;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return ESL_FETCH_TIMEOUT_MS;
  }
  return Math.floor(parsed);
}

export function isRetriableEslFetchError(error: unknown): boolean {
  if (error == null || typeof error !== "object") {
    return false;
  }

  const name = "name" in error ? String(error.name) : "";
  if (name === "TimeoutError" || name === "AbortError") {
    return true;
  }
  if (error instanceof TypeError) {
    return true;
  }

  const code = "code" in error ? String(error.code) : "";
  if (RETRIABLE_NETWORK_CODES.has(code)) {
    return true;
  }

  if (error instanceof Error && error.cause) {
    return isRetriableEslFetchError(error.cause);
  }

  return false;
}

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function fetchEslPayload(apiUrl: string, timeoutMs: number): Promise<unknown> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= ESL_FETCH_MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(apiUrl, {
        headers: {
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        throw new Error(`ESL matches request failed with status ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      lastError = error;
      const canRetry = attempt < ESL_FETCH_MAX_ATTEMPTS && isRetriableEslFetchError(error);
      if (!canRetry) {
        throw error;
      }

      logger.warn(
        { err: error, attempt, timeoutMs, retryDelayMs: ESL_FETCH_RETRY_DELAY_MS },
        "ESL matches request timed out or failed; retrying",
      );
      await delay(ESL_FETCH_RETRY_DELAY_MS);
    }
  }

  throw lastError;
}

export class LeonessaMatchesService {
  constructor(private readonly apiUrl = ESL_MATCHES_API_URL) {}

  async getMatches({
    useFallback = true,
    useFixtureFlag = env.ESL_USE_FIXTURE,
    nodeEnv = process.env.NODE_ENV,
    vercelEnv = process.env.VERCEL_ENV,
  }: GetMatchesOptions = {}): Promise<Match[]> {
    const runtime = { nodeEnv, vercelEnv };
    const skipNetwork = shouldUseDevFallback(runtime, {
      credentialPresent: true,
      forceFlag: useFixtureFlag,
    });

    if (skipNetwork) {
      logEslFixture("flag");
      return loadEslDevFixture();
    }

    try {
      const payload = await fetchEslPayload(this.apiUrl, resolveEslFetchTimeoutMs());

      if (!isEslMatchPayload(payload)) {
        throw new Error("ESL matches response has an unsupported shape");
      }

      return mapEslMatches(payload);
    } catch (error) {
      if (isDevFallbackContext(runtime)) {
        logEslFixture("fetch-failed");
        return loadEslDevFixture();
      }

      if (!useFallback) {
        throw error;
      }

      console.warn("ESL matches unavailable; using Leonessa Cup mock data.", error);
      return getMockMatches();
    }
  }
}

export const leonessaMatchesService = new LeonessaMatchesService();
