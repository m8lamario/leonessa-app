import { describe, expect, it } from "vitest";

import { assertDevelopmentDatabaseUrl } from "@/lib/dev-database-url";

const remoteUrl = "postgresql://leonessa:secret@ep-example.neon.tech/neondb";
const localUrl = "postgresql://leonessa:p%40ss@127.0.0.1:5433/leonessa_dev";

describe("development database guard", () => {
  it("accepts loopback hosts in development", () => {
    expect(() => assertDevelopmentDatabaseUrl(localUrl, "development")).not.toThrow();
    expect(() =>
      assertDevelopmentDatabaseUrl(
        "postgresql://leonessa:secret@localhost:5433/leonessa_dev",
        "development",
      ),
    ).not.toThrow();
    expect(() =>
      assertDevelopmentDatabaseUrl(
        "postgresql://leonessa:secret@LocalHost:5433/leonessa_dev",
        "development",
      ),
    ).not.toThrow();
  });

  it("refuses a remote host in development without echoing the url", () => {
    expect(() => assertDevelopmentDatabaseUrl(remoteUrl, "development")).toThrow(
      /localhost or 127\.0\.0\.1/,
    );

    try {
      assertDevelopmentDatabaseUrl(remoteUrl, "development");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).not.toContain("ep-example");
      expect(message).not.toContain("secret");
      expect(message).not.toContain("neondb");
    }
  });

  it("refuses query-string hosts that bypass the authority", () => {
    expect(() =>
      assertDevelopmentDatabaseUrl(
        "postgresql://leonessa:secret@127.0.0.1:5433/leonessa_dev?host=ep-example.neon.tech",
        "development",
      ),
    ).toThrow(/127\.0\.0\.1/);
    expect(() =>
      assertDevelopmentDatabaseUrl(
        "postgresql://leonessa:secret@localhost:5433/leonessa_dev?hostaddr=8.8.8.8",
        "development",
      ),
    ).toThrow(/127\.0\.0\.1/);
  });

  it("refuses an unparseable or empty url in development", () => {
    expect(() => assertDevelopmentDatabaseUrl("not a url", "development")).toThrow(/127\.0\.0\.1/);
    expect(() => assertDevelopmentDatabaseUrl("", "development")).toThrow(/127\.0\.0\.1/);
  });

  it("allows a remote url outside development", () => {
    expect(() => assertDevelopmentDatabaseUrl(remoteUrl, "production")).not.toThrow();
    expect(() => assertDevelopmentDatabaseUrl(remoteUrl, "test")).not.toThrow();
    expect(() => assertDevelopmentDatabaseUrl(remoteUrl, undefined)).not.toThrow();
  });
});
