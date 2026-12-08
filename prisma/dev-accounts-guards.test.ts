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
const previewHost = "ep-preview-branch-xxxx.eu-central-1.aws.neon.tech";
const otherPreviewHost = "ep-other-branch-yyyy.eu-central-1.aws.neon.tech";
const previewUrl = `postgresql://leonessa:super-secret@${previewHost}/neondb`;
const productionHost = "ep-wispy-resonance-bgynceqm.eu-central-1.aws.neon.tech";
const productionPoolerHost = "ep-wispy-resonance-bgynceqm-pooler.eu-central-1.aws.neon.tech";
const productionUrl = `postgresql://leonessa:super-secret@${productionHost}/neondb`;
const productionPoolerUrl = `postgresql://leonessa:super-secret@${productionPoolerHost}/neondb`;
const optInLeaks = [
  secretUrl,
  previewUrl,
  productionUrl,
  "super-secret",
  previewHost,
  otherPreviewHost,
  productionHost,
  productionPoolerHost,
  "ep-wispy-resonance-bgynceqm",
];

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

  it("accepts an exact Neon preview host when the opt-in matches", () => {
    expect(() => assertLocalDatabaseUrl(previewUrl, previewHost)).not.toThrow();
    expect(() =>
      assertLocalDatabaseUrl(previewUrl, `  ${previewHost.toUpperCase()}  `),
    ).not.toThrow();
    expect(() =>
      assertLocalDatabaseUrl(
        `postgresql://leonessa:super-secret@${previewHost.toUpperCase()}/neondb`,
        previewHost,
      ),
    ).not.toThrow();
  });

  it("reads DEV_ACCOUNTS_ALLOWED_DB_HOST from the environment when omitted", () => {
    const previous = process.env.DEV_ACCOUNTS_ALLOWED_DB_HOST;
    process.env.DEV_ACCOUNTS_ALLOWED_DB_HOST = previewHost;
    try {
      expect(() => assertLocalDatabaseUrl(previewUrl)).not.toThrow();
    } finally {
      if (previous === undefined) {
        delete process.env.DEV_ACCOUNTS_ALLOWED_DB_HOST;
      } else {
        process.env.DEV_ACCOUNTS_ALLOWED_DB_HOST = previous;
      }
    }
  });

  it("accepts query-string hosts that match the opt-in", () => {
    expect(() =>
      assertLocalDatabaseUrl(
        `postgresql://leonessa:super-secret@127.0.0.1:5433/leonessa_dev?host=${previewHost}`,
        previewHost,
      ),
    ).not.toThrow();
    expect(() =>
      assertLocalDatabaseUrl(
        `postgresql://leonessa:super-secret@localhost:5433/leonessa_dev?hostaddr=${previewHost}`,
        previewHost,
      ),
    ).not.toThrow();
  });

  it("refuses an opt-in that names a different host", () => {
    expectRefusalWithoutLeak(
      () => assertLocalDatabaseUrl(previewUrl, otherPreviewHost),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
    expectRefusalWithoutLeak(
      () =>
        assertLocalDatabaseUrl(
          `postgresql://leonessa:super-secret@${otherPreviewHost}/neondb`,
          previewHost,
        ),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
    expectRefusalWithoutLeak(
      () =>
        assertLocalDatabaseUrl(
          `postgresql://leonessa:super-secret@${previewHost}.evil.com/neondb`,
          previewHost,
        ),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
    expectRefusalWithoutLeak(
      () =>
        assertLocalDatabaseUrl(
          `postgresql://leonessa:super-secret@127.0.0.1:5433/leonessa_dev?host=${otherPreviewHost}`,
          previewHost,
        ),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
    expectRefusalWithoutLeak(
      () =>
        assertLocalDatabaseUrl(
          `postgresql://leonessa:super-secret@sub.${previewHost}/neondb`,
          previewHost,
        ),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
  });

  it("refuses an opt-in that does not end with .neon.tech", () => {
    expectRefusalWithoutLeak(
      () => assertLocalDatabaseUrl(previewUrl, "db.example.com"),
      LOCAL_DATABASE_REFUSAL,
      [...optInLeaks, "db.example.com"],
    );
    expectRefusalWithoutLeak(
      () =>
        assertLocalDatabaseUrl(
          previewUrl,
          "ep-preview-branch-xxxx.eu-central-1.aws.neon.tech.example.com",
        ),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
    expectRefusalWithoutLeak(
      () => assertLocalDatabaseUrl(previewUrl, `${previewHost}:5432`),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
    expectRefusalWithoutLeak(
      () => assertLocalDatabaseUrl(previewUrl, "neon.tech"),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
  });

  it("refuses the production Neon host even when the opt-in names it", () => {
    expectRefusalWithoutLeak(
      () => assertLocalDatabaseUrl(productionUrl, productionHost),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
    expectRefusalWithoutLeak(
      () => assertLocalDatabaseUrl(productionPoolerUrl, productionPoolerHost),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
    expectRefusalWithoutLeak(
      () =>
        assertLocalDatabaseUrl(
          `postgresql://leonessa:super-secret@127.0.0.1:5433/leonessa_dev?host=${productionHost}`,
          productionHost,
        ),
      LOCAL_DATABASE_REFUSAL,
      optInLeaks,
    );
  });

  it("still accepts loopback hosts when an opt-in is set", () => {
    expect(() => assertLocalDatabaseUrl(localUrl, previewHost)).not.toThrow();
  });
});

describe("production refusals with Neon preview opt-in", () => {
  it("refuses NODE_ENV=production even with a matching opt-in", () => {
    expectRefusalWithoutLeak(
      () => {
        assertNotProduction("production", undefined);
        assertLocalDatabaseUrl(previewUrl, previewHost);
      },
      PRODUCTION_REFUSAL,
      optInLeaks,
    );
  });

  it("refuses VERCEL_ENV=preview even with a matching opt-in", () => {
    expectRefusalWithoutLeak(
      () => {
        assertNotProduction("development", "preview");
        assertLocalDatabaseUrl(previewUrl, previewHost);
      },
      PRODUCTION_REFUSAL,
      optInLeaks,
    );
  });

  it("refuses VERCEL_ENV=production even with a matching opt-in", () => {
    expectRefusalWithoutLeak(
      () => {
        assertNotProduction("development", "production");
        assertLocalDatabaseUrl(previewUrl, previewHost);
      },
      PRODUCTION_REFUSAL,
      optInLeaks,
    );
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
