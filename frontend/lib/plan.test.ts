import { describe, expect, it } from "vitest";

import { gapsIn, readPlan } from "./plan";
import { PLAN } from "./plan.test-data";

const BEFORE = Date.parse("2027-03-01T00:00:00Z") / 1000;

describe("whether a plan can become a hackathon", () => {
  /* A reviewer approving something the contract refuses finds out after the
     organizer has been told yes. */
  it("finds nothing missing in a complete one, blank criterion rows included", () => {
    expect(gapsIn(PLAN, BEFORE)).toEqual([]);
  });

  it("names a judge who was mistyped rather than leaving them out", () => {
    expect(gapsIn({ ...PLAN, judges: [...PLAN.judges, "GABC"] }, BEFORE)).toEqual([
      { step: 2, what: "A judge address is not valid" },
    ]);
  });

  it("does not take dates that have already gone by", () => {
    expect(gapsIn(PLAN, Date.parse("2027-04-01T00:00:00Z") / 1000)).toHaveLength(1);
  });
});

describe("reading a plan back", () => {
  it("keeps every answer through a trip to the database", () => {
    expect(readPlan(JSON.parse(JSON.stringify(PLAN)))).toEqual(PLAN);
  });

  /* It is sent by a browser and drawn for a reviewer signed in as staff. */
  it("drops a picture that is not an https address", () => {
    expect(readPlan({ ...PLAN, logo: "javascript:alert(1)", banner: "data:text/html,x" })).toMatchObject({ logo: "", banner: "" });
  });

  it("refuses what is not a plan, and a prize in an asset we do not offer", () => {
    expect(readPlan(null)).toBeNull();
    expect(readPlan({ name: "Acme" })).toBeNull();
    expect(readPlan({ ...PLAN, asset: "C".repeat(56) })).toBeNull();
  });
});
