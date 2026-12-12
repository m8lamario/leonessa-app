import { describe, expect, it } from "vitest";

import { STAFF_GRACE_MS, isStaffInsideGraceWindow, staffSettledMatchWhere } from "./staff-grace";

describe("staff grace window", () => {
  const now = new Date("2026-12-12T18:00:00.000Z");

  it("is open for a STAFF match finished less than 5 minutes ago", () => {
    expect(
      isStaffInsideGraceWindow(
        { managedBy: "STAFF", finishedAt: new Date(now.getTime() - 60_000) },
        now,
      ),
    ).toBe(true);
  });

  it("is closed after 5 minutes and for ESL matches", () => {
    expect(
      isStaffInsideGraceWindow(
        { managedBy: "STAFF", finishedAt: new Date(now.getTime() - STAFF_GRACE_MS) },
        now,
      ),
    ).toBe(false);
    expect(
      isStaffInsideGraceWindow({ managedBy: "ESL", finishedAt: new Date(now.getTime() - 60_000) }, now),
    ).toBe(false);
  });

  it("builds a prisma filter that keeps ESL and settled STAFF", () => {
    const where = staffSettledMatchWhere(now);
    expect(where).toEqual({
      OR: [
        { managedBy: "ESL" },
        { AND: [{ managedBy: "STAFF" }, { finishedAt: { lte: new Date(now.getTime() - STAFF_GRACE_MS) } }] },
      ],
    });
  });
});
