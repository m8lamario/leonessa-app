export type DevFallbackRuntime = {
  nodeEnv: string | undefined;
  vercelEnv: string | undefined;
};

export type AccountEmailKind = "verification" | "reset";

export type EmailDeliveryPlan =
  | {
      action: "fallback";
      logLink: boolean;
      fields: { to: string; type: AccountEmailKind; link: string };
    }
  | { action: "send" }
  | { action: "unavailable" };

/**
 * Non-production only. Vercel production (`VERCEL_ENV=production`) is treated
 * like NODE_ENV=production even if the Node env string differs.
 */
export function isDevFallbackContext(runtime: DevFallbackRuntime): boolean {
  return runtime.nodeEnv !== "production" && runtime.vercelEnv !== "production";
}

/**
 * A fallback is on only outside production, and only when the credential is
 * missing or the force flag is the string `"true"`.
 */
export function shouldUseDevFallback(
  runtime: DevFallbackRuntime,
  options: { credentialPresent: boolean; forceFlag: string | undefined },
): boolean {
  if (!isDevFallbackContext(runtime)) return false;
  return !options.credentialPresent || options.forceFlag === "true";
}

/** Link / secret logs are development-only so CI (`NODE_ENV=test`) stays quiet. */
export function shouldLogDevSecret(nodeEnv: string | undefined): boolean {
  return nodeEnv === "development";
}

/**
 * Google sign-in stays visible in production even without keys.
 * Outside production the button is shown only when both OAuth env vars are set.
 */
export function shouldShowGoogleSignIn(input: {
  nodeEnv: string | undefined;
  vercelEnv: string | undefined;
  googleId: string | undefined;
  googleSecret: string | undefined;
}): boolean {
  if (!isDevFallbackContext({ nodeEnv: input.nodeEnv, vercelEnv: input.vercelEnv })) {
    return true;
  }
  return Boolean(input.googleId?.trim() && input.googleSecret?.trim());
}

export function buildAccountEmailLink(
  kind: AccountEmailKind,
  token: string,
  appUrl: string,
): string {
  const path = kind === "verification" ? "/verify-email" : "/reset-password";
  return new URL(`${path}?token=${token}`, appUrl).toString();
}

export function planEmailDelivery(input: {
  nodeEnv: string | undefined;
  vercelEnv: string | undefined;
  hasCredentials: boolean;
  forceFlag: string | undefined;
  kind: AccountEmailKind;
  to: string;
  token: string;
  appUrl: string;
}): EmailDeliveryPlan {
  if (
    shouldUseDevFallback(
      { nodeEnv: input.nodeEnv, vercelEnv: input.vercelEnv },
      { credentialPresent: input.hasCredentials, forceFlag: input.forceFlag },
    )
  ) {
    return {
      action: "fallback",
      logLink: shouldLogDevSecret(input.nodeEnv),
      fields: {
        to: input.to,
        type: input.kind,
        link: buildAccountEmailLink(input.kind, input.token, input.appUrl),
      },
    };
  }

  if (!input.hasCredentials) {
    return { action: "unavailable" };
  }

  return { action: "send" };
}
