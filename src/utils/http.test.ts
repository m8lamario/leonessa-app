import { describe, expect, it } from "vitest";

import { AppError } from "@/utils/errors";
import { assertSameOrigin } from "@/utils/http";

describe("same-origin CSRF guard", () => {
  it("accepts the configured application origin", () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    const request = new Request("http://localhost:3000/api/account/context", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
    });
    expect(() => assertSameOrigin(request)).not.toThrow();
  });

  it("rejects a foreign origin and missing origin on mutations", () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    const foreign = new Request("http://localhost:3000/api/account/context", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    expect(() => assertSameOrigin(foreign)).toThrow(AppError);

    const missing = new Request("http://localhost:3000/api/account/context", { method: "POST" });
    expect(() => assertSameOrigin(missing)).toThrow(AppError);
  });
});
