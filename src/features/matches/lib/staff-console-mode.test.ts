import { describe, expect, it } from "vitest";

import {
  canControlOfficialMatch,
  canTakeOverOfficialMatch,
  staffMatchSourceBadge,
  staffMatchSourceLabel,
} from "./staff-console-mode";

describe("staff console mode for LCS matches", () => {
  it("shows live controls on LCS matches only when both live flags are on", () => {
    expect(canControlOfficialMatch({ managedBy: "LCS", lcsLiveControlsEnabled: true })).toBe(true);
    expect(canControlOfficialMatch({ managedBy: "LCS", lcsLiveControlsEnabled: false })).toBe(false);
    expect(canControlOfficialMatch({ managedBy: "LCS" })).toBe(false);
    expect(canControlOfficialMatch({ managedBy: "STAFF" })).toBe(true);
    expect(canControlOfficialMatch({ managedBy: "ESL" })).toBe(false);
  });

  it("never offers takeover on LCS matches", () => {
    expect(canTakeOverOfficialMatch("LCS")).toBe(false);
    expect(canTakeOverOfficialMatch("STAFF")).toBe(false);
    expect(canTakeOverOfficialMatch("ESL")).toBe(true);
  });

  it("labels LCS as LegaCalcioStudenti, not ESL", () => {
    expect(staffMatchSourceLabel("LCS")).toBe("Gestita da LegaCalcioStudenti");
    expect(staffMatchSourceBadge("LCS")).toBe(" · LCS");
    expect(staffMatchSourceLabel("ESL")).toBe("Gestita da ESL");
    expect(staffMatchSourceLabel("STAFF")).toBe("Gestita dallo staff");
  });
});
