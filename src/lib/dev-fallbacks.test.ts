import { describe, expect, it } from "vitest";

import eslDevFixture from "@/features/cup/fixtures/esl-matches.dev.json";
import { isEslMatchPayload, mapEslMatches } from "@/features/cup/utils";

import {
  isDevFallbackContext,
  planEmailDelivery,
  shouldLogDevSecret,
  shouldShowGoogleSignIn,
  shouldUseDevFallback,
} from "./dev-fallbacks";

const development = { nodeEnv: "development", vercelEnv: undefined };
const production = { nodeEnv: "production", vercelEnv: undefined };
const vercelProduction = { nodeEnv: "development", vercelEnv: "production" };
const testEnv = { nodeEnv: "test", vercelEnv: undefined };

const SAMPLE_TOKEN = "ab".repeat(32);
const SAMPLE_APP_URL = "http://127.0.0.1:3000";

describe("dev fallback context", () => {
  it("allows development and test, not production or VERCEL_ENV=production", () => {
    expect(isDevFallbackContext(development)).toBe(true);
    expect(isDevFallbackContext(testEnv)).toBe(true);
    expect(isDevFallbackContext(production)).toBe(false);
    expect(isDevFallbackContext(vercelProduction)).toBe(false);
    expect(isDevFallbackContext({ nodeEnv: "production", vercelEnv: "production" })).toBe(false);
  });
});

describe("shouldUseDevFallback", () => {
  it("rejects production and VERCEL_ENV=production even with the force flag", () => {
    expect(shouldUseDevFallback(production, { credentialPresent: false, forceFlag: "true" })).toBe(
      false,
    );
    expect(
      shouldUseDevFallback(vercelProduction, { credentialPresent: false, forceFlag: "true" }),
    ).toBe(false);
    expect(shouldUseDevFallback(production, { credentialPresent: true, forceFlag: "true" })).toBe(
      false,
    );
  });

  it("enables the fallback in development when the key is missing", () => {
    expect(
      shouldUseDevFallback(development, { credentialPresent: false, forceFlag: undefined }),
    ).toBe(true);
  });

  it("enables the fallback in development when the force flag is true", () => {
    expect(shouldUseDevFallback(development, { credentialPresent: true, forceFlag: "true" })).toBe(
      true,
    );
  });

  it("keeps the real service in development when the key is present and the flag is off", () => {
    expect(
      shouldUseDevFallback(development, { credentialPresent: true, forceFlag: undefined }),
    ).toBe(false);
    expect(shouldUseDevFallback(development, { credentialPresent: true, forceFlag: "false" })).toBe(
      false,
    );
  });

  it("enables the fallback in NODE_ENV=test when the key is missing", () => {
    expect(shouldUseDevFallback(testEnv, { credentialPresent: false, forceFlag: undefined })).toBe(
      true,
    );
  });
});

describe("shouldShowGoogleSignIn", () => {
  it("always shows the button in production even without keys", () => {
    expect(
      shouldShowGoogleSignIn({
        nodeEnv: "production",
        vercelEnv: undefined,
        googleId: undefined,
        googleSecret: undefined,
      }),
    ).toBe(true);
  });

  it("always shows the button when VERCEL_ENV is production even without keys", () => {
    expect(
      shouldShowGoogleSignIn({
        nodeEnv: "development",
        vercelEnv: "production",
        googleId: undefined,
        googleSecret: undefined,
      }),
    ).toBe(true);
  });

  it("hides the button in development when keys are missing", () => {
    expect(
      shouldShowGoogleSignIn({
        nodeEnv: "development",
        vercelEnv: undefined,
        googleId: undefined,
        googleSecret: undefined,
      }),
    ).toBe(false);
  });

  it("shows the button in development when both keys are present", () => {
    expect(
      shouldShowGoogleSignIn({
        nodeEnv: "development",
        vercelEnv: undefined,
        googleId: "client-id",
        googleSecret: "client-secret",
      }),
    ).toBe(true);
  });

  it("hides the button when only one key is present", () => {
    expect(
      shouldShowGoogleSignIn({
        nodeEnv: "development",
        vercelEnv: undefined,
        googleId: "client-id",
        googleSecret: undefined,
      }),
    ).toBe(false);
    expect(
      shouldShowGoogleSignIn({
        nodeEnv: "development",
        vercelEnv: undefined,
        googleId: undefined,
        googleSecret: "client-secret",
      }),
    ).toBe(false);
    expect(
      shouldShowGoogleSignIn({
        nodeEnv: "development",
        vercelEnv: undefined,
        googleId: "  ",
        googleSecret: "client-secret",
      }),
    ).toBe(false);
  });
});

describe("shouldLogDevSecret", () => {
  it("is true only for NODE_ENV=development", () => {
    expect(shouldLogDevSecret("development")).toBe(true);
    expect(shouldLogDevSecret("test")).toBe(false);
    expect(shouldLogDevSecret("production")).toBe(false);
    expect(shouldLogDevSecret(undefined)).toBe(false);
  });
});

describe("planEmailDelivery", () => {
  const base = {
    kind: "verification" as const,
    to: "user@example.com",
    token: SAMPLE_TOKEN,
    appUrl: SAMPLE_APP_URL,
  };

  it("stays unavailable in production without a key and does not log the link", () => {
    const plan = planEmailDelivery({
      ...base,
      nodeEnv: "production",
      vercelEnv: undefined,
      hasCredentials: false,
      forceFlag: "true",
    });

    expect(plan).toEqual({ action: "unavailable" });
  });

  it("falls back in development without a key and exposes the link, not a token field", () => {
    const plan = planEmailDelivery({
      ...base,
      nodeEnv: "development",
      vercelEnv: undefined,
      hasCredentials: false,
      forceFlag: undefined,
    });

    expect(plan.action).toBe("fallback");
    if (plan.action !== "fallback") return;

    expect(plan.logLink).toBe(true);
    expect(plan.fields).toEqual({
      to: "user@example.com",
      type: "verification",
      link: `${SAMPLE_APP_URL}/verify-email?token=${SAMPLE_TOKEN}`,
    });
    expect(plan.fields).not.toHaveProperty("token");
  });

  it("falls back in development when the flag is true even with credentials", () => {
    const plan = planEmailDelivery({
      ...base,
      kind: "reset",
      nodeEnv: "development",
      vercelEnv: undefined,
      hasCredentials: true,
      forceFlag: "true",
    });

    expect(plan.action).toBe("fallback");
    if (plan.action !== "fallback") return;
    expect(plan.fields.type).toBe("reset");
    expect(plan.fields.link).toContain("/reset-password?token=");
  });

  it("sends through the real service in development when the key is present and the flag is off", () => {
    expect(
      planEmailDelivery({
        ...base,
        nodeEnv: "development",
        vercelEnv: undefined,
        hasCredentials: true,
        forceFlag: undefined,
      }),
    ).toEqual({ action: "send" });
  });

  it("does not enable the secret log in NODE_ENV=test", () => {
    const plan = planEmailDelivery({
      ...base,
      nodeEnv: "test",
      vercelEnv: undefined,
      hasCredentials: false,
      forceFlag: undefined,
    });

    expect(plan.action).toBe("fallback");
    if (plan.action !== "fallback") return;
    expect(plan.logLink).toBe(false);
  });
});

describe("ESL dev fixture", () => {
  it("maps two scheduled matches with isolated ids and school names", () => {
    expect(isEslMatchPayload(eslDevFixture)).toBe(true);

    const matches = mapEslMatches(eslDevFixture);
    expect(matches).toHaveLength(2);

    const forbidden = /calini|copernico|arnaldo|castelli/i;
    const seedIds = new Set(["dev-castelli-copernico", "dev-copernico-castelli"]);

    for (const match of matches) {
      expect(match.id).toMatch(/^dev-fixture-/);
      expect(seedIds.has(match.id)).toBe(false);
      expect(match.status).not.toBe("completed");
      expect(match.status).toBe("scheduled");
      expect(match.homeTeam.name).not.toMatch(forbidden);
      expect(match.awayTeam.name).not.toMatch(forbidden);
    }
  });
});
