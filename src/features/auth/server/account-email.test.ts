import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppError } from "@/utils/errors";

const { envState, loggerInfo, sendMock } = vi.hoisted(() => ({
  envState: {
    NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3000",
    RESEND_API_KEY: undefined as string | undefined,
    RESEND_FROM_EMAIL: undefined as string | undefined,
    DEV_LOG_EMAILS: undefined as string | undefined,
  },
  loggerInfo: vi.fn(),
  sendMock: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    info: (...args: unknown[]) => loggerInfo(...args),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock("@/env", () => ({
  env: envState,
}));

vi.mock("resend", () => ({
  Resend: class Resend {
    emails = { send: sendMock };
  },
}));

vi.mock("node:fs/promises", () => ({
  readFile: vi.fn().mockResolvedValue(Buffer.from("logo")),
}));

import { sendVerificationEmail } from "./account-email";

const SAMPLE_TOKEN = "ab".repeat(32);

describe("sendVerificationEmail", () => {
  beforeEach(() => {
    loggerInfo.mockReset();
    sendMock.mockReset();
    sendMock.mockResolvedValue({ error: null });
    envState.RESEND_API_KEY = undefined;
    envState.RESEND_FROM_EMAIL = undefined;
    envState.DEV_LOG_EMAILS = undefined;
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("throws 503 in production without a key and does not log the link", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");

    await expect(sendVerificationEmail("user@example.com", SAMPLE_TOKEN)).rejects.toMatchObject({
      name: "AppError",
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    });
    expect(loggerInfo).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();

    await expect(sendVerificationEmail("user@example.com", SAMPLE_TOKEN)).rejects.toBeInstanceOf(
      AppError,
    );
    expect(JSON.stringify(loggerInfo.mock.calls)).not.toContain(SAMPLE_TOKEN);
  });

  it("skips Resend in development without a key and logs the link field", async () => {
    vi.stubEnv("NODE_ENV", "development");

    await expect(sendVerificationEmail("user@example.com", SAMPLE_TOKEN)).resolves.toBeUndefined();
    expect(sendMock).not.toHaveBeenCalled();
    expect(loggerInfo).toHaveBeenCalledTimes(1);
    const [fields, message] = loggerInfo.mock.calls[0] as [Record<string, unknown>, string];
    expect(message).toContain("fallback di sviluppo");
    expect(fields).toMatchObject({
      to: "user@example.com",
      type: "verification",
    });
    expect(fields.link).toBe(`http://127.0.0.1:3000/verify-email?token=${SAMPLE_TOKEN}`);
    expect(fields).not.toHaveProperty("token");
  });

  it("skips Resend in NODE_ENV=test without logging the link", async () => {
    vi.stubEnv("NODE_ENV", "test");

    await expect(sendVerificationEmail("user@example.com", SAMPLE_TOKEN)).resolves.toBeUndefined();
    expect(sendMock).not.toHaveBeenCalled();
    expect(loggerInfo).not.toHaveBeenCalled();
  });
});
