import { describe, expect, it } from "vitest";

import { officialMatchEventsWhere } from "./official-events";

describe("officialMatchEventsWhere", () => {
  it("drops voided rows and leftover ESL events on a STAFF match", () => {
    expect(officialMatchEventsWhere({ managedBy: "STAFF" })).toEqual({
      voidedAt: null,
      source: { not: "ESL" },
    });
  });

  it("keeps ESL events on an ESL match, still dropping voided rows", () => {
    expect(officialMatchEventsWhere({ managedBy: "ESL" })).toEqual({ voidedAt: null });
  });

  it("keeps only LCS events on an LCS match", () => {
    expect(officialMatchEventsWhere({ managedBy: "LCS" })).toEqual({
      voidedAt: null,
      source: "LCS",
    });
  });

  it("when the match is unknown, excludes ESL events of STAFF matches and non-LCS events of LCS matches", () => {
    expect(officialMatchEventsWhere()).toEqual({
      voidedAt: null,
      NOT: {
        OR: [
          { AND: [{ source: "ESL" }, { match: { managedBy: "STAFF" } }] },
          { AND: [{ source: { not: "LCS" } }, { match: { managedBy: "LCS" } }] },
        ],
      },
    });
  });
});
