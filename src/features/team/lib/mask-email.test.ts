import { describe, expect, it } from "vitest";

import { maskEmail } from "./mask-email";

describe("maskEmail", () => {
  it("keeps the first local and domain characters and the TLD", () => {
    expect(maskEmail("mario@dominio.it")).toBe("m***@d***.it");
    expect(maskEmail("  Ada.Lovelace@Example.COM ")).toBe("A***@E***.COM");
  });

  it("does not include the rest of the address", () => {
    const masked = maskEmail("nora.neri@scuola.edu.it");
    expect(masked).toBe("n***@s***.it");
    expect(masked).not.toContain("nora");
    expect(masked).not.toContain("neri");
    expect(masked).not.toContain("scuola");
  });
});
