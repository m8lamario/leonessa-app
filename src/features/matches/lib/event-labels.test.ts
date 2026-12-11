import { describe, expect, it } from "vitest";

import { matchEventLabel } from "./event-labels";

describe("matchEventLabel", () => {
  it("translates raw event keys to Italian", () => {
    expect(matchEventLabel("GOAL")).toBe("Gol");
    expect(matchEventLabel("ASSIST")).toBe("Assist");
    expect(matchEventLabel("YELLOW_CARD")).toBe("Cartellino giallo");
    expect(matchEventLabel("RED_CARD")).toBe("Cartellino rosso");
    expect(matchEventLabel("OWN_GOAL")).toBe("Autogol");
  });
});
