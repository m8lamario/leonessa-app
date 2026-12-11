import { describe, expect, it } from "vitest";

import { formatVoteCountdown, mvpNotifyCopy, weeklyPlayerNotifyCopy } from "./week-copy";

describe("fan copy", () => {
  it("keeps push copy on initials, never a full name", () => {
    const weekly = weeklyPlayerNotifyCopy({ initials: "GL", jerseyNumber: 9, schoolShortName: "CAL" });
    expect(weekly.body).toContain("GL");
    expect(weekly.body).not.toMatch(/Greta|Longhi/i);
    const mvp = mvpNotifyCopy({ initials: "NF", jerseyNumber: 7, schoolShortName: "ARN" });
    expect(mvp.body).toContain("NF");
    expect(mvp.body).not.toMatch(/Nina|Ferri/i);
  });

  it("formats the countdown with days and hours", () => {
    const now = new Date("2026-12-10T12:00:00.000Z");
    const closes = new Date(now.getTime() + 3 * 86_400_000 + 4 * 3_600_000);
    expect(formatVoteCountdown(closes, now)).toBe("Chiude tra 3g 4h");
    expect(formatVoteCountdown(now, now)).toBe("Urne chiuse");
  });
});
