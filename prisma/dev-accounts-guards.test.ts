import { describe, expect, it } from "vitest";

import {
  assertLocalDatabaseUrl,
  assertNotProduction,
  assertPasswordLength,
  LOCAL_DATABASE_REFUSAL,
  PRODUCTION_REFUSAL,
  SHORT_PASSWORD_REFUSAL,
} from "./dev-accounts-guards.mjs";

const secretUrl = "postgresql://leonessa:super-secret@ep-example.neon.tech/neondb";
const localUrl = "postgresql://leonessa:p%40ss@127.0.0.1:5433/leonessa_dev";
const shortPassword = "too-short-1";

function expectRefusalWithoutLeak(run: () => void, expected: string, leaks: string[]) {
  expect(run).toThrow(expected);
  try {
    run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    expect(message).toBe(expected);
    for (const leak of leaks) {
      expect(message).not.toContain(leak);
    }
  }
}

describe("assertNotProduction", () => {
  it("allows development, test, and unset NODE_ENV", () => {
    expect(() => assertNotProduction("development", undefined)).not.toThrow();
    expect(() => assertNotProduction("test", undefined)).not.toThrow();
    expect(() => assertNotProduction(undefined, undefined)).not.toThrow();
    expect(() => assertNotProduction("development", "")).not.toThrow();
    expect(() => assertNotProduction("development", "development")).not.toThrow();
  });

  it("refuses NODE_ENV production case-insensitively", () => {
    expectRefusalWithoutLeak(
      () => assertNotProduction("production", undefined),
      PRODUCTION_REFUSAL,
      [secretUrl, "super-secret"],
    );
    expectRefusalWithoutLeak(
      () => assertNotProduction("Production", undefined),
      PRODUCTION_REFUSAL,
      [secretUrl, "super-secret"],
    );
    expectRefusalWithoutLeak(
      () => assertNotProduction(" PRODUCTION ", undefined),
      PRODUCTION_REFUSAL,
      [secretUrl, "super-secret"],
    );
  });

  it("refuses VERCEL_ENV production and any non-development value", () => {
    expectRefusalWithoutLeak(
      () => assertNotProduction("development", "production"),
      PRODUCTION_REFUSAL,
      [secretUrl, "super-secret"],
    );
    expectRefusalWithoutLeak(() => assertNotProduction(undefined, "preview"), PRODUCTION_REFUSAL, [
      secretUrl,
      "super-secret",
    ]);
  });
});

describe("assertLocalDatabaseUrl", () => {
  it("accepts loopback hosts", () => {
    expect(() => assertLocalDatabaseUrl(localUrl)).not.toThrow();
    expect(() =>
      assertLocalDatabaseUrl("postgresql://leonessa:secret@localhost:5433/leonessa_dev"),
    ).not.toThrow();
    expect(() =>
      assertLocalDatabaseUrl("postgresql://leonessa:secret@LocalHost:5433/leonessa_dev"),
    ).not.toThrow();
  });

  it("refuses Neon, pooler, and hostnames that only contain 127.0.0.1", () => {
    const leaks = ["ep-example", "super-secret", "neondb", "127.0.0.1.neon.tech"];

    expectRefusalWithoutLeak(
      () => assertLocalDatabaseUrl(secretUrl),
      LOCAL_DATABASE_REFUSAL,
      leaks,
    );
    expectRefusalWithoutLeak(
      () =>
        assertLocalDatabaseUrl(
          "postgresql://leonessa:super-secret@ep-xxx-pooler.eu-central-1.aws.neon.tech/neondb",
        ),
      LOCAL_DATABASE_REFUSAL,
      ["ep-xxx-pooler", "super-secret", "neondb"],
    );
    expectRefusalWithoutLeak(
      () => assertLocalDatabaseUrl("postgresql://leonessa:super-secret@127.0.0.1.neon.tech/neondb"),
      LOCAL_DATABASE_REFUSAL,
      leaks,
    );
  });

  it("refuses query-string hosts that bypass the authority", () => {
    expectRefusalWithoutLeak(
      () =>
        assertLocalDatabaseUrl(
          "postgresql://leonessa:super-secret@127.0.0.1:5433/leonessa_dev?host=ep-example.neon.tech",
        ),
      LOCAL_DATABASE_REFUSAL,
      ["ep-example", "super-secret"],
    );
    expectRefusalWithoutLeak(
      () =>
        assertLocalDatabaseUrl(
          "postgresql://leonessa:super-secret@localhost:5433/leonessa_dev?hostaddr=8.8.8.8",
        ),
      LOCAL_DATABASE_REFUSAL,
      ["8.8.8.8", "super-secret"],
    );
  });

  it("refuses an unparseable or empty url without echoing it", () => {
    expectRefusalWithoutLeak(() => assertLocalDatabaseUrl("not a url"), LOCAL_DATABASE_REFUSAL, [
      "not a url",
    ]);
    expectRefusalWithoutLeak(() => assertLocalDatabaseUrl(""), LOCAL_DATABASE_REFUSAL, []);
  });
});

describe("assertPasswordLength", () => {
  it("accepts passwords of at least 12 characters", () => {
    expect(() => assertPasswordLength("twelve chars")).not.toThrow();
  });

  it("refuses a short password without printing it", () => {
    expectRefusalWithoutLeak(() => assertPasswordLength(shortPassword), SHORT_PASSWORD_REFUSAL, [
      shortPassword,
      secretUrl,
      "super-secret",
    ]);
  });
});
