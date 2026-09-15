import { NextResponse } from "next/server";

import type { ApiError } from "@/types/api";
import { AppError } from "@/utils/errors";

export function createRequestId(request?: Request): string {
  return request?.headers.get("x-request-id")?.trim() || crypto.randomUUID();
}

export function jsonError(error: unknown, requestId?: string): NextResponse<ApiError> {
  if (error instanceof AppError) {
    return NextResponse.json(
      { code: error.code, message: error.message, requestId },
      { status: error.status },
    );
  }

  const message = error instanceof Error ? error.message : "Errore interno del server";
  return NextResponse.json(
    { code: "INTERNAL_ERROR", message, requestId },
    { status: 500 },
  );
}

export function assertSameOrigin(request: Request): void {
  const allowed = allowedOrigins();
  const origin = request.headers.get("origin");
  if (origin) {
    if (!allowed.has(origin)) {
      throw new AppError("FORBIDDEN", "Origine non valida.", 403);
    }
    return;
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererOrigin = new URL(referer).origin;
      if (!allowed.has(refererOrigin)) {
        throw new AppError("FORBIDDEN", "Origine non valida.", 403);
      }
      return;
    } catch {
      throw new AppError("FORBIDDEN", "Origine non valida.", 403);
    }
  }

  throw new AppError("FORBIDDEN", "Origine richiesta.", 403);
}

function allowedOrigins(): Set<string> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const origin = new URL(appUrl).origin;
  const origins = new Set([origin]);
  if (origin.includes("localhost")) {
    origins.add(origin.replace("localhost", "127.0.0.1"));
  }
  if (origin.includes("127.0.0.1")) {
    origins.add(origin.replace("127.0.0.1", "localhost"));
  }
  return origins;
}
