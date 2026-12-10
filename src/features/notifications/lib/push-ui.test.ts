import { describe, expect, it } from "vitest";

import {
  PUSH_DENIED_HINT,
  WEB_PUSH_UNAVAILABLE_COPY,
  isWebPushUnavailable,
  pushPermissionAction,
  pushPermissionLabel,
} from "./push-ui";

describe("push UI copy", () => {
  it("treats web without a VAPID key as unavailable", () => {
    expect(isWebPushUnavailable(false, null)).toBe(true);
    expect(isWebPushUnavailable(false, "")).toBe(true);
    expect(isWebPushUnavailable(false, "key")).toBe(false);
    expect(isWebPushUnavailable(true, null)).toBe(false);
  });

  it("labels prompt, denied and granted without a retry-from-settings CTA", () => {
    expect(pushPermissionLabel("prompt", false)).toBe("Non richiesto");
    expect(pushPermissionAction("prompt", false)).toBe("enable");

    expect(pushPermissionLabel("denied", false)).toBe("Negato");
    expect(pushPermissionAction("denied", false)).toBe("retry");
    expect(PUSH_DENIED_HINT).toContain("telefono");

    expect(pushPermissionLabel("granted", false)).toBe("Concesso");
    expect(pushPermissionAction("granted", false)).toBeNull();
  });

  it("hides the action when web push is missing", () => {
    expect(pushPermissionLabel("prompt", true)).toBe(WEB_PUSH_UNAVAILABLE_COPY);
    expect(pushPermissionAction("prompt", true)).toBeNull();
    expect(pushPermissionAction("denied", true)).toBeNull();
    expect(pushPermissionLabel("unsupported", false)).toBe(WEB_PUSH_UNAVAILABLE_COPY);
    expect(pushPermissionAction("unsupported", false)).toBeNull();
  });
});
