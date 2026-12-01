import { describe, expect, it } from "vitest";

import {
  PLATFORM_FEE_BPS,
  FEE_THRESHOLD_DOLLAR_UNITS,
  PLATFORM_FEE_COLLECTOR,
  columnsFrom,
  feeBpsForPrize,
  feeHonoured,
  handleOf,
  whatIsWrong,
  type Draft,
} from "./organizing";

const draft: Draft = {
  organization: "Acme",
  contactEmail: "team@acme.dev",
  link: "",
  eventName: "Acme Hack",
  prizeEstimate: "10000",
  participantsEstimate: "150",
  format: "online",
  city: "",
  xHandle: "",
  startsOn: "2027-03-12",
  endsOn: "2027-03-14",
  teamSize: "4",
  soloAllowed: "",
  judging: "judges",
  judgesReady: "no",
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

describe("organizer application details", () => {
  /* An end before the start is a typo, and a reviewer reading it cannot tell
     which of the two dates was meant. */
  it("refuses an end date before the start date", () => {
    expect(whatIsWrong({ ...draft, endsOn: "2027-03-10" })).not.toBeNull();
    expect(whatIsWrong({ ...draft, endsOn: "2027-03-12" })).toBeNull();
  });

  /* Whether judges are lined up only means something when there are judges. */
  it("asks whether judges are ready only when judges pick winners", () => {
    expect(whatIsWrong({ ...draft, judgesReady: "" })).not.toBeNull();
    expect(whatIsWrong({ ...draft, judging: "community", judgesReady: "" })).toBeNull();
    expect(columnsFrom({ ...draft, judging: "community" }, "someone").judges_ready).toBeNull();
  });

  it("records solo entry only when the box was ticked", () => {
    expect(columnsFrom(draft, "someone").solo_allowed).toBe(false);
    expect(columnsFrom({ ...draft, soloAllowed: "yes" }, "someone").solo_allowed).toBe(true);
  });

  it("reads an X username however it was typed", () => {
    expect(handleOf("@ada")).toBe("ada");
    expect(handleOf("https://x.com/ada_dev")).toBe("ada_dev");
    expect(handleOf("not a handle")).toBeNull();
  });

  it("writes the dates as a readable window", () => {
    expect(columnsFrom(draft, "someone").event_window).toBe("12 – 14 March 2027");
  });
});

describe("platform fee threshold", () => {
  it("keeps an event under five thousand dollars free", () => {
    expect(feeBpsForPrize(FEE_THRESHOLD_DOLLAR_UNITS - BigInt(1))).toBe(0);
  });

  it("charges five percent from exactly five thousand dollars", () => {
    expect(feeBpsForPrize(FEE_THRESHOLD_DOLLAR_UNITS)).toBe(PLATFORM_FEE_BPS);
  });

  it("charges the 15,000 dollar case shown in the creation form", () => {
    expect(feeBpsForPrize(BigInt(15_000) * BigInt(10_000_000))).toBe(500);
  });
});

describe("whether a listed hackathon carries the fee it owes", () => {
  const line = FEE_THRESHOLD_DOLLAR_UNITS;
  const elsewhere = "GAMX62ZD4FWIKMWGVPEDR6WNL2TYTPQMO2ZJEAZUAON7VCZ5G2GWDF7W";

  it("lets a free event under the line through whatever it declares", () => {
    expect(feeHonoured({ total: line - BigInt(1), platformFeeBps: 0, platformFeeCollector: elsewhere })).toBe(true);
  });

  it("refuses an event at the line that declares itself free", () => {
    expect(feeHonoured({ total: line, platformFeeBps: 0, platformFeeCollector: PLATFORM_FEE_COLLECTOR })).toBe(false);
  });

  it("refuses an event at the line that pays the fee to somebody else", () => {
    expect(feeHonoured({ total: line, platformFeeBps: PLATFORM_FEE_BPS, platformFeeCollector: elsewhere })).toBe(false);
  });

  it("accepts an event at the line that pays the platform", () => {
    expect(
      feeHonoured({ total: line, platformFeeBps: PLATFORM_FEE_BPS, platformFeeCollector: PLATFORM_FEE_COLLECTOR }),
    ).toBe(true);
  });
});
