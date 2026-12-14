import { describe, expect, it } from "vitest";

import { teamMemberDisplayName, teamMemberInitials } from "./display-name";

describe("teamMemberDisplayName", () => {
  it("uses the linked user name", () => {
    expect(
      teamMemberDisplayName({
        jerseyNumber: 10,
        user: { name: "Mario", surname: "Rossi" },
      }),
    ).toBe("Mario Rossi");
  });

  it("uses placeholder first and last name when there is no user", () => {
    expect(
      teamMemberDisplayName({
        firstName: "Anna",
        lastName: "Bianchi",
        jerseyNumber: 9,
        user: null,
      }),
    ).toBe("Anna Bianchi");
  });

  it("falls back to jersey number then a generic label", () => {
    expect(teamMemberDisplayName({ jerseyNumber: 7, user: { name: null, surname: null } })).toBe(
      "Giocatore #7",
    );
    expect(teamMemberDisplayName({ user: { name: null, surname: null } })).toBe("Giocatore");
  });
});

describe("teamMemberInitials", () => {
  it("uses the first letter of name and surname", () => {
    expect(teamMemberInitials({ user: { name: "Mario", surname: "Rossi" } })).toBe("MR");
    expect(teamMemberInitials({ firstName: "Anna", lastName: "Bianchi", user: null })).toBe("AB");
    expect(teamMemberInitials({ jerseyNumber: 9, user: { name: null, surname: null } })).toBe("9");
  });
});
