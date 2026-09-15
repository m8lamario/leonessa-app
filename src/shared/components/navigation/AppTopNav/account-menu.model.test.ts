import { describe, expect, it } from "vitest";

import {
  contextOptionLabel,
  nextSelectableIndex,
  shouldShowContextSwitcher,
  type AccountContextOption,
} from "./account-menu.model";

const user: AccountContextOption = {
  assignmentId: "1",
  label: "Utente",
  scopeLabel: null,
  isActive: true,
  homePath: "/dashboard",
};

const player: AccountContextOption = {
  assignmentId: "2",
  label: "Giocatore",
  scopeLabel: "Castelli",
  isActive: false,
  homePath: "/player-workspace",
};

describe("account menu context model", () => {
  it("shows Visualizza come only with multiple eligible contexts", () => {
    expect(shouldShowContextSwitcher([user])).toBe(false);
    expect(shouldShowContextSwitcher([user, player])).toBe(true);
  });

  it("formats scope labels and wraps keyboard indexes", () => {
    expect(contextOptionLabel(player)).toBe("Giocatore · Castelli");
    expect(contextOptionLabel(user)).toBe("Utente");
    expect(nextSelectableIndex(0, 1, 3)).toBe(1);
    expect(nextSelectableIndex(0, -1, 3)).toBe(2);
  });
});
