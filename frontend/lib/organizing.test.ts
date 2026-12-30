import { describe, expect, it } from "vitest";

import {
  PLATFORM_FEE_BPS,
  FEE_THRESHOLD_DOLLAR_UNITS,
  PLATFORM_FEE_COLLECTOR,
  columnsFrom,
  feeBpsForPrize,
  feeHonoured,
  handleOf,
  suggestionFrom,
  whatIsWrong,
  type Application,
  type Draft,
} from "./organizing";

const draft: Draft = {
  organization: "Acme",
  contactEmail: "team@acme.dev",
  link: "",
  eventName: "Acme Hack",
  prizeEstimate: "10000",
  format: "online",
  city: "",
  xHandle: "",
  startsAt: "2027-03-12T10:00",
  endsAt: "2027-03-14T18:00",
  timeZone: "Europe/Istanbul",
  teamSize: "4",
  soloAllowed: "",
  judging: "judges",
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
     which of the two was meant. */
  it("refuses an end that is not after the start", () => {
    expect(whatIsWrong({ ...draft, endsAt: "2027-03-12T09:00" })).not.toBeNull();
    expect(whatIsWrong({ ...draft, endsAt: "2027-03-12T18:00" })).toBeNull();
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

  /* A time with no zone beside it is a different moment to every reader. */
  it("writes the window with its hours and its zone", () => {
    expect(columnsFrom(draft, "someone").event_window).toBe(
      "12 March 2027 10:00 – 14 March 2027 18:00 (GMT+3)",
    );
    expect(whatIsWrong({ ...draft, timeZone: "" })).not.toBeNull();
    expect(whatIsWrong({ ...draft, timeZone: "Mars/Olympus" })).not.toBeNull();
  });

  /* The column refuses anything longer than eighty characters. */
  it("fits the longest window in its column", () => {
    const longest = {
      ...draft,
      startsAt: "2027-09-12T10:00",
      endsAt: "2027-09-24T18:00",
      timeZone: "Asia/Kathmandu",
    };

    expect(columnsFrom(longest, "someone").event_window.length).toBeLessThanOrEqual(80);
  });

  /* Clocks go forward in Berlin on 28 March 2027, so the offset has to be the
     one in force when the event starts rather than today's. */
  it("uses the offset in force on the day", () => {
    const berlin = { ...draft, timeZone: "Europe/Berlin", endsAt: "2027-04-02T18:00" };

    expect(columnsFrom({ ...berlin, startsAt: "2027-03-27T10:00" }, "someone").event_window).toContain("(GMT+1)");
    expect(columnsFrom({ ...berlin, startsAt: "2027-03-29T10:00" }, "someone").event_window).toContain("(GMT+2)");
  });
});

describe("what an application hands to the creation form", () => {
  const sent = {
    eventName: "Open House",
    eventWindow: "12 March 2027 10:00 – 14 March 2027 18:00 (GMT+5:30)",
    startsOn: "2027-03-12",
    endsOn: "2027-03-14",
    format: "online",
    city: null,
  } as Application;

  /* The hours were typed on the applicant's clock, and the form may be opened
     on another one, so what travels is the moment and not the digits. */
  it("reads the moments back with the offset they were written in", () => {
    const { startsAt, endsAt, location } = suggestionFrom(sent);

    expect(startsAt).toBe(Date.parse("2027-03-12T04:30:00Z") / 1000);
    expect(endsAt).toBe(Date.parse("2027-03-14T12:30:00Z") / 1000);
    expect(location).toBe("Virtual");
  });

  it("offers no dates from an application that described them in words", () => {
    expect(suggestionFrom({ ...sent, eventWindow: "Sometime in March" }).startsAt).toBeNull();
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
