import { afterEach, describe, expect, it, vi } from "vitest";

import { selectMigrateDatabaseUrl } from "./migrate-url.mjs";

const UNPOOLED = "postgres://user:unpooled-secret@ep-direct.neon.tech:5432/db?sslmode=require";
const DIRECT = "postgres://user:direct-secret@ep-direct-url.neon.tech:5432/db";
const NON_POOLING = "postgres://user:nonpooling-secret@ep-nonpooling.neon.tech:5432/db";
const DATABASE = "postgres://user:database-secret@ep-app.neon.tech:5432/db";
const POOLED_DATABASE =
  "postgres://user:pooled-secret@ep-app-pooler.eu-central-1.aws.neon.tech:5432/db?sslmode=require";

describe("selectMigrateDatabaseUrl", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prefers DATABASE_URL_UNPOOLED over DIRECT_URL, POSTGRES_URL_NON_POOLING and DATABASE_URL", () => {
    const result = selectMigrateDatabaseUrl({
      DATABASE_URL_UNPOOLED: UNPOOLED,
      DIRECT_URL: DIRECT,
      POSTGRES_URL_NON_POOLING: NON_POOLING,
      DATABASE_URL: POOLED_DATABASE,
    });

    expect(result).toEqual({ url: UNPOOLED, usedDirectHost: true });
  });

  it("uses DIRECT_URL when UNPOOLED is missing", () => {
    const result = selectMigrateDatabaseUrl({
      DIRECT_URL: DIRECT,
      POSTGRES_URL_NON_POOLING: NON_POOLING,
      DATABASE_URL: DATABASE,
    });

    expect(result).toEqual({ url: DIRECT, usedDirectHost: true });
  });

  it("uses POSTGRES_URL_NON_POOLING when UNPOOLED and DIRECT_URL are missing", () => {
    const result = selectMigrateDatabaseUrl({
      POSTGRES_URL_NON_POOLING: NON_POOLING,
      DATABASE_URL: DATABASE,
    });

    expect(result).toEqual({ url: NON_POOLING, usedDirectHost: true });
  });

  it("falls back to DATABASE_URL", () => {
    const result = selectMigrateDatabaseUrl({ DATABASE_URL: DATABASE });

    expect(result).toEqual({ url: DATABASE, usedDirectHost: false });
  });

  it("strips -pooler from the chosen hostname", () => {
    const result = selectMigrateDatabaseUrl({ DATABASE_URL: POOLED_DATABASE });

    expect(result.usedDirectHost).toBe(true);
    expect(result.url).toBe(
      "postgres://user:pooled-secret@ep-app.eu-central-1.aws.neon.tech:5432/db?sslmode=require",
    );
  });

  it("leaves a hostname without -pooler unchanged", () => {
    const result = selectMigrateDatabaseUrl({ DATABASE_URL: DATABASE });

    expect(result).toEqual({ url: DATABASE, usedDirectHost: false });
  });

  it("does not rewrite -pooler outside the hostname", () => {
    const url = "postgres://user-pooler:secret@ep-app.neon.tech:5432/db-pooler";
    const result = selectMigrateDatabaseUrl({ DATABASE_URL: url });

    expect(result).toEqual({ url, usedDirectHost: false });
  });

  it("handles an invalid URL without throwing or printing it", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const invalid = "postgres://user:super-secret-password@bad host";

    expect(() => selectMigrateDatabaseUrl({ DATABASE_URL: invalid })).not.toThrow();
    const result = selectMigrateDatabaseUrl({ DATABASE_URL: invalid });
    expect(result).toEqual({ url: invalid, usedDirectHost: false });

    const printed = [...log.mock.calls, ...error.mock.calls, ...info.mock.calls, ...warn.mock.calls]
      .flat()
      .map(String)
      .join(" ");
    expect(printed).not.toContain("super-secret-password");
    expect(printed).not.toContain(invalid);
  });
});
