import "server-only";

import { env } from "@/env";
import { isDevFallbackContext, shouldUseDevFallback } from "@/lib/dev-fallbacks";
import { logger } from "@/lib/logger";

import eslDevFixture from "../fixtures/esl-matches.dev.json";
import type { Match } from "../types";
import { getMockMatches, isEslMatchPayload, mapEslMatches } from "../utils";

export const ESL_MATCHES_API_URL = "https://api.estudentsleague.com/matches/?format=json";
export const ESL_FETCH_TIMEOUT_MS = 5_000;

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
      const response = await fetch(this.apiUrl, {
        headers: {
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(ESL_FETCH_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error(`ESL matches request failed with status ${response.status}`);
      }

      const payload: unknown = await response.json();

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
