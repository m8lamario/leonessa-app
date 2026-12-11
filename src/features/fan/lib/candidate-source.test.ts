import { describe, expect, it } from "vitest";

import { snapshotFromMember } from "../server/candidate-source";

const member = {
  id: "player-1",
  jerseyNumber: 9,
  fantasyRole: "ATTACCANTE",
  user: { name: "Ada", surname: "Azzurri" },
  team: { name: "Fan CAL", school: { shortName: "CAL", primaryColor: "#305cff" } },
};

const stats = { goals: 2, assists: 1, yellowCards: 0, redCards: 0, eventPoints: 200 };

describe("candidate source tagging", () => {
  it("marks automatic shortlists as EVENTS and admin picks as ADMIN", () => {
    const fromEvents = snapshotFromMember(member, stats, 1, "EVENTS");
    expect(fromEvents.source).toBe("EVENTS");
    expect(fromEvents.initials).toBe("AA");
    expect(fromEvents.goals).toBe(2);

    const fromAdmin = snapshotFromMember(
      member,
      { goals: 0, assists: 0, yellowCards: 0, redCards: 0, eventPoints: 0 },
      1,
      "ADMIN",
    );
    expect(fromAdmin.source).toBe("ADMIN");
    expect(fromAdmin.goals).toBe(0);
    expect(JSON.stringify(fromAdmin)).not.toMatch(/Ada|Azzurri/);
  });
});
