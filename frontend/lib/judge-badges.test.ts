import { describe, expect, it } from "vitest";

import { badgesFrom } from "./judge-badges";

describe("judge badges", () => {
  it("name each badge after the hackathon it was earned at", () => {
    expect(badgesFrom(["C1"], [{ contract_id: "C1", slug: "nova-hack", name: "Nova Hack" }])).toEqual([
      { contractId: "C1", slug: "nova-hack", name: "Nova Hack", label: "Nova Hack Judge", logoUrl: null },
    ]);
  });

  /* Only hackathons the rules named this person for. A badge for an event
     they merely looked at would be a claim nobody made. */
  it("leave out hackathons this person was not named to judge", () => {
    expect(badgesFrom(["C1"], [{ contract_id: "C2", slug: "other", name: "Other" }])).toEqual([]);
  });

  /* Two of their wallets on one bench is still one badge. */
  it("show one badge per hackathon however many of their wallets judge it", () => {
    const row = { contract_id: "C1", slug: "nova-hack", name: "Nova Hack" };

    expect(badgesFrom(["C1", "C1"], [row, row])).toHaveLength(1);
  });

  it("skip a hackathon with no name to put on the badge", () => {
    expect(badgesFrom(["C1"], [{ contract_id: "C1", slug: "x", name: "  " }])).toEqual([]);
  });
});
