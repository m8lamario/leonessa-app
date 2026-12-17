import { describe, expect, it } from "vitest";

import {
  fetchShareCardSponsorLogoDataUrl,
  SHARE_CARD_LOGO_FETCH_MAX_BYTES,
  shareCardSponsorLogoSrc,
} from "./share-card-logo";

const ALLOWED = "https://res.cloudinary.com/leonessa/image/upload/v1/logo.png";
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

function jsonResponse(init: {
  ok?: boolean;
  status?: number;
  contentType?: string | null;
  body?: Buffer;
  url?: string;
  contentLength?: string;
}): Response {
  const headers = new Headers();
  if (init.contentType != null) headers.set("content-type", init.contentType);
  if (init.contentLength) headers.set("content-length", init.contentLength);
  const body = Uint8Array.from(init.body ?? PNG_BYTES);
  return new Response(body, {
    status: init.status ?? (init.ok === false ? 500 : 200),
    headers,
  });
}

describe("share card sponsor logo fetch", () => {
  it("returns a data URL for an allowlisted image", async () => {
    const dataUrl = await fetchShareCardSponsorLogoDataUrl(ALLOWED, {
      cloudName: "leonessa",
      fetch: async () =>
        jsonResponse({
          contentType: "image/png",
          body: PNG_BYTES,
          url: ALLOWED,
        }),
    });
    expect(dataUrl).toBe(`data:image/png;base64,${PNG_BYTES.toString("base64")}`);
    expect(shareCardSponsorLogoSrc(dataUrl)).toBe(dataUrl);
  });

  it("falls back to name-only when the URL is not on the Cloudinary allowlist", async () => {
    let called = false;
    const dataUrl = await fetchShareCardSponsorLogoDataUrl("https://evil.example/logo.png", {
      cloudName: "leonessa",
      fetch: async () => {
        called = true;
        return jsonResponse({ contentType: "image/png" });
      },
    });
    expect(called).toBe(false);
    expect(dataUrl).toBeNull();
  });

  it("falls back to name-only on timeout", async () => {
    const dataUrl = await fetchShareCardSponsorLogoDataUrl(ALLOWED, {
      cloudName: "leonessa",
      timeoutMs: 20,
      fetch: (_input, init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        }),
    });
    expect(dataUrl).toBeNull();
  });

  it("falls back to name-only on non-ok status", async () => {
    const dataUrl = await fetchShareCardSponsorLogoDataUrl(ALLOWED, {
      cloudName: "leonessa",
      fetch: async () => jsonResponse({ ok: false, status: 503, contentType: "image/png" }),
    });
    expect(dataUrl).toBeNull();
  });

  it("does not follow redirects and falls back to name-only on 3xx", async () => {
    let redirectMode: RequestInit["redirect"] | undefined;
    let followed = false;
    const dataUrl = await fetchShareCardSponsorLogoDataUrl(ALLOWED, {
      cloudName: "leonessa",
      fetch: async (_input, init) => {
        redirectMode = init?.redirect;
        if (init?.redirect === "follow") followed = true;
        return jsonResponse({
          status: 302,
          contentType: "image/png",
          url: "https://evil.example/logo.png",
        });
      },
    });
    expect(redirectMode).toBe("manual");
    expect(followed).toBe(false);
    expect(dataUrl).toBeNull();
  });

  it("does not fetch when no Cloudinary cloud name is configured", async () => {
    let called = false;
    const dataUrl = await fetchShareCardSponsorLogoDataUrl(ALLOWED, {
      fetch: async () => {
        called = true;
        return jsonResponse({ contentType: "image/png" });
      },
    });
    expect(called).toBe(false);
    expect(dataUrl).toBeNull();
  });

  it("falls back to name-only on a non-image content-type", async () => {
    const dataUrl = await fetchShareCardSponsorLogoDataUrl(ALLOWED, {
      cloudName: "leonessa",
      fetch: async () => jsonResponse({ contentType: "text/html" }),
    });
    expect(dataUrl).toBeNull();
  });

  it("falls back to name-only when the body is too large", async () => {
    const huge = Buffer.alloc(SHARE_CARD_LOGO_FETCH_MAX_BYTES + 1, 1);
    const dataUrl = await fetchShareCardSponsorLogoDataUrl(ALLOWED, {
      cloudName: "leonessa",
      fetch: async () =>
        jsonResponse({
          contentType: "image/png",
          body: huge,
          contentLength: String(huge.byteLength),
        }),
    });
    expect(dataUrl).toBeNull();
  });

  it("does not pass a remote URL through to ImageResponse", () => {
    expect(shareCardSponsorLogoSrc(ALLOWED)).toBeNull();
    expect(shareCardSponsorLogoSrc(null)).toBeNull();
  });
});
