import { describe, expect, it } from "vitest";

import {
  SANDBOX_USER_EMAIL_PREFIX,
  SANDBOX_USER_EMAIL_SUFFIX,
  isSandboxUserEmail,
} from "./sandbox-scope";

describe("isSandboxUserEmail", () => {
  it("accepts seed sandbox-user and sandbox-player addresses", () => {
    expect(isSandboxUserEmail(`sandbox-user-1${SANDBOX_USER_EMAIL_SUFFIX}`)).toBe(true);
    expect(isSandboxUserEmail(`sandbox-player-3${SANDBOX_USER_EMAIL_SUFFIX}`)).toBe(true);
    expect(isSandboxUserEmail(`${SANDBOX_USER_EMAIL_PREFIX}ops${SANDBOX_USER_EMAIL_SUFFIX}`)).toBe(
      true,
    );
  });

  it("rejects real or partial lookalikes", () => {
    expect(isSandboxUserEmail("sandbox-user-1@gmail.com")).toBe(false);
    expect(isSandboxUserEmail(`user-1${SANDBOX_USER_EMAIL_SUFFIX}`)).toBe(false);
    expect(isSandboxUserEmail("mario@example.com")).toBe(false);
    expect(isSandboxUserEmail("")).toBe(false);
  });
});
