export type LcsS2SErrorCode =
  | "INVALID_PAYLOAD"
  | "UNAUTHENTICATED"
  | "BAD_SIGNATURE"
  | "STALE_TIMESTAMP"
  | "REPLAY_NONCE"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "MATCH_NOT_FOUND"
  | "IDEMPOTENCY_CONFLICT"
  | "VERSION_CONFLICT"
  | "MATCH_LOCKED"
  | "SOURCE_VERSION_STALE"
  | "RATE_LIMITED"
  | "INTEGRATION_DISABLED"
  | "INTEGRATION_MISCONFIGURED"
  | "TIMEOUT"
  | "NETWORK"
  | "INTERNAL_ERROR";

const STATUS: Record<LcsS2SErrorCode, number> = {
  INVALID_PAYLOAD: 400,
  UNAUTHENTICATED: 401,
  BAD_SIGNATURE: 401,
  STALE_TIMESTAMP: 401,
  REPLAY_NONCE: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  MATCH_NOT_FOUND: 404,
  IDEMPOTENCY_CONFLICT: 409,
  VERSION_CONFLICT: 409,
  MATCH_LOCKED: 409,
  SOURCE_VERSION_STALE: 409,
  RATE_LIMITED: 429,
  INTEGRATION_DISABLED: 503,
  INTEGRATION_MISCONFIGURED: 503,
  TIMEOUT: 504,
  NETWORK: 503,
  INTERNAL_ERROR: 500,
};

export class LcsS2SError extends Error {
  readonly code: LcsS2SErrorCode;
  readonly status: number;

  constructor(code: LcsS2SErrorCode, message?: string, status?: number) {
    super(message ?? code);
    this.name = "LcsS2SError";
    this.code = code;
    this.status = status ?? STATUS[code];
  }
}

export function parseLcsErrorCode(body: string): string | undefined {
  try {
    const parsed = JSON.parse(body) as { error?: { code?: string } };
    return parsed.error?.code;
  } catch {
    return undefined;
  }
}

export function isLcsNotFoundError(error: unknown): boolean {
  return error instanceof LcsS2SError && error.code === "NOT_FOUND";
}

export function lcsErrorFromResponse(status: number, body: string): LcsS2SError {
  const code = parseLcsErrorCode(body);
  if (code === "VERSION_CONFLICT") return new LcsS2SError("VERSION_CONFLICT");
  if (code === "MATCH_LOCKED") return new LcsS2SError("MATCH_LOCKED");
  if (code === "IDEMPOTENCY_CONFLICT") return new LcsS2SError("IDEMPOTENCY_CONFLICT");
  if (code === "FORBIDDEN") return new LcsS2SError("FORBIDDEN");
  if (code === "NOT_FOUND" || code === "MATCH_NOT_FOUND") return new LcsS2SError("NOT_FOUND");
  if (status === 401) return new LcsS2SError("UNAUTHENTICATED");
  if (status === 403) return new LcsS2SError("FORBIDDEN");
  if (status === 404) return new LcsS2SError("NOT_FOUND");
  if (status === 409) return new LcsS2SError("IDEMPOTENCY_CONFLICT");
  if (status === 429) return new LcsS2SError("RATE_LIMITED");
  return new LcsS2SError("INTERNAL_ERROR", undefined, status);
}
