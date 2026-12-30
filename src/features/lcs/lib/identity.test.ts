import { afterEach, describe, expect, it } from "vitest";

import {
  initialsFromLcsProjection,
  isLcsVisibilityFresh,
  lcsRosterPersonalFields,
  playerLabelForSurface,
  reducedPlayerLabel,
  resolvePlayerIdentity,
} from "./identity";

const member = {
  externalPlayerId: "p1",
  jerseyNumber: 10,
  firstName: "Anna",
  lastName: "Bianchi",
  profileAllowed: true,
  statsAllowed: true,
  photoAllowed: true,
  lcsDisplayLabel: "Anna B.",
  lcsFullName: null,
  lcsVisibilityConfirmedAt: new Date(),
  erasedAt: null,
  team: { school: { shortName: "CAL", name: "Calini" } },
};

afterEach(() => {
  delete process.env.LCS_PERSONAL_DATA_TTL_SECONDS;
  delete process.env.LCS_ROSTER_S2S_ENABLED;
  delete process.env.LCS_BASE_URL;
  delete process.env.LCS_S2S_HMAC_SECRET;
});

describe("LCS identity", () => {
  it("uses the resolved Lega label on authenticated surfaces when consent is fresh", () => {
    const identity = resolvePlayerIdentity(member, "authenticated");
    expect(identity.label).toBe("Anna B.");
    expect(identity.showsResolvedName).toBe(true);
    expect(identity.photoAllowed).toBe(true);
  });

  it("falls back to initials, school and number when TTL expired", () => {
    process.env.LCS_PERSONAL_DATA_TTL_SECONDS = "300";
    const stale = {
      ...member,
      lcsVisibilityConfirmedAt: new Date(Date.now() - 10 * 60 * 1000),
    };
    expect(isLcsVisibilityFresh(stale.lcsVisibilityConfirmedAt)).toBe(false);
    const identity = resolvePlayerIdentity(stale, "authenticated");
    expect(identity.label).toBe(reducedPlayerLabel(stale));
    expect(identity.label).toContain("#10");
    expect(identity.showsResolvedName).toBe(false);
    expect(identity.photoAllowed).toBe(false);
  });

  it("shows the resolved name on public cards when profileAllowed and confirmation is fresh", () => {
    const card = resolvePlayerIdentity(member, "public_card");
    expect(card.label).toBe("Anna B.");
    expect(card.showsResolvedName).toBe(true);
    expect(card.photoAllowed).toBe(false);
  });

  it("uses initials, school and number on vote when there is no local name", () => {
    process.env.LCS_ROSTER_S2S_ENABLED = "true";
    process.env.LCS_BASE_URL = "https://lega.example";
    process.env.LCS_S2S_HMAC_SECRET = "s2s-secret";
    const unlabeled = {
      ...member,
      profileAllowed: false,
      firstName: null,
      lastName: null,
      lcsDisplayLabel: "#1 A. B.",
      lcsInitials: "AB",
      jerseyNumber: 1,
    };
    expect(playerLabelForSurface(unlabeled, "vote")).toBe("CAL #1 AB");
    expect(playerLabelForSurface(unlabeled, "vote")).not.toBe("Giocatore #1");
  });

  it("keeps Giocatore #n on vote when the roster flag is off", () => {
    delete process.env.LCS_ROSTER_S2S_ENABLED;
    expect(
      playerLabelForSurface(
        {
          jerseyNumber: 1,
          firstName: null,
          lastName: null,
          user: { name: null, surname: null },
        },
        "vote",
      ),
    ).toBe("Giocatore #1");
  });

  it("never shows the resolved name on push", () => {
    expect(resolvePlayerIdentity(member, "push").showsResolvedName).toBe(false);
  });

  it("keeps non-identifying initials when the full name is not stored", () => {
    const reduced = {
      ...member,
      profileAllowed: false,
      firstName: null,
      lastName: null,
      lcsFullName: null,
      lcsDisplayLabel: "#10 A. B.",
      lcsInitials: "AB",
    };
    const identity = resolvePlayerIdentity(reduced, "fantasy");
    expect(identity.label).toContain("AB");
    expect(identity.label).toContain("#10");
    expect(identity.showsResolvedName).toBe(false);
  });
});

describe("LCS roster personal projection", () => {
  it("extracts initials from reduced labels and from Nome C.", () => {
    expect(initialsFromLcsProjection({ displayLabel: "#10 M. R." })).toBe("MR");
    expect(initialsFromLcsProjection({ displayLabel: "Anna B." })).toBe("AB");
    expect(initialsFromLcsProjection({ fullName: "Mario Rossi", displayLabel: "#10" })).toBe("MR");
    expect(initialsFromLcsProjection({ displayLabel: "#10" })).toBeNull();
  });

  it("does not store a full name or erasedAt when profile is not allowed", () => {
    const fields = lcsRosterPersonalFields({
      displayLabel: "#7 M. R.",
      fullName: "Mario Rossi",
      photoUrl: "https://cdn.example/p.jpg",
      position: "Attaccante",
      version: 3,
      visibility: { profileAllowed: false, statsAllowed: true, photoAllowed: true },
    });
    expect(fields.erasedAt).toBeNull();
    expect(fields.lcsFullName).toBeNull();
    expect(fields.firstName).toBeNull();
    expect(fields.lastName).toBeNull();
    expect(fields.avatarUrl).toBeNull();
    expect(fields.lcsInitials).toBe("MR");
    expect(fields.profileAllowed).toBe(false);
    expect(fields.lcsDisplayLabel).toBe("#7 M. R.");
  });

  it("stores consented full name parts and initials from Nome C. without a surname", () => {
    const named = lcsRosterPersonalFields({
      displayLabel: "Mario Rossi",
      fullName: "Mario Rossi",
      visibility: { profileAllowed: true, statsAllowed: true, photoAllowed: false },
      version: 1,
    });
    expect(named.firstName).toBe("Mario");
    expect(named.lastName).toBe("Rossi");
    expect(named.lcsFullName).toBe("Mario Rossi");

    const masked = lcsRosterPersonalFields({
      displayLabel: "Nome C.",
      fullName: null,
      visibility: { profileAllowed: true, statsAllowed: false, photoAllowed: false },
      version: 2,
    });
    expect(masked.lcsFullName).toBeNull();
    expect(masked.firstName).toBeNull();
    expect(masked.lastName).toBeNull();
    expect(masked.lcsInitials).toBe("NC");
    expect(masked.erasedAt).toBeNull();
  });
});
