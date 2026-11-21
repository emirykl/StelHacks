import { describe, expect, it } from "vitest";

import {
  ABOVE_THRESHOLD_FEE_BPS,
  FEE_THRESHOLD_DOLLAR_UNITS,
  columnsFrom,
  feeBpsForPrize,
  whatIsWrong,
  type Draft,
} from "./organizing";

const draft: Draft = {
  organization: "Acme",
  contactEmail: "team@acme.dev",
  link: "",
  eventName: "Acme Hack",
  eventWindow: "March 2027",
  prizeEstimate: "10000",
  participantsEstimate: "150",
  format: "online",
  city: "",
};

describe("organizer application format", () => {
  /* Without it a reviewer cannot tell a weekend in a hall from a month online,
     and has to write back to ask before deciding anything. */
  it("refuses an application that does not say how the event is held", () => {
    expect(whatIsWrong({ ...draft, format: "" })).not.toBeNull();
  });

  it("asks for a city only when somebody will be in a room", () => {
    expect(whatIsWrong(draft)).toBeNull();
    expect(whatIsWrong({ ...draft, format: "in_person" })).not.toBeNull();
    expect(whatIsWrong({ ...draft, format: "hybrid", city: "Istanbul" })).toBeNull();
  });

  /* A city typed and then abandoned by switching to online would otherwise be
     stored as if the event had one. */
  it("drops the city of an online event", () => {
    expect(columnsFrom({ ...draft, city: "Istanbul" }, "someone").city).toBeNull();
  });
});

describe("platform fee threshold", () => {
  it("keeps a zero-rate event free through exactly five thousand dollars", () => {
    expect(feeBpsForPrize(0, FEE_THRESHOLD_DOLLAR_UNITS)).toBe(0);
  });

  it("charges five percent above five thousand dollars", () => {
    expect(feeBpsForPrize(0, FEE_THRESHOLD_DOLLAR_UNITS + BigInt(1))).toBe(
      ABOVE_THRESHOLD_FEE_BPS,
    );
  });

  it("charges the 15,000 dollar case shown in the creation form", () => {
    expect(feeBpsForPrize(0, BigInt(15_000) * BigInt(10_000_000))).toBe(500);
  });

  it("does not reduce a higher granted rate", () => {
    expect(feeBpsForPrize(750, FEE_THRESHOLD_DOLLAR_UNITS + BigInt(1))).toBe(750);
  });
});
