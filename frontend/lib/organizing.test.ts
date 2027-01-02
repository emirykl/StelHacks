import { describe, expect, it } from "vitest";

import {
  PLATFORM_FEE_BPS,
  FEE_THRESHOLD_DOLLAR_UNITS,
  PLATFORM_FEE_COLLECTOR,
  columnsFrom,
  feeBpsForPrize,
  feeHonoured,
  gapsAbout,
  handleOf,
  isReady,
  type About,
  type Application,
} from "./organizing";
import { PLAN } from "./plan.test-data";

const about: About = { organization: "Acme", contactEmail: "team@acme.dev", link: "", xHandle: "" };

describe("who is applying", () => {
  it("asks for a name and an email, and for nothing else", () => {
    expect(gapsAbout(about)).toEqual([]);
    expect(gapsAbout({ organization: " ", contactEmail: "acme.dev", link: "", xHandle: "" })).toHaveLength(2);
  });

  /* Almost nobody types the front of an address, and the column insists on it. */
  it("takes a website without its https", () => {
    expect(gapsAbout({ ...about, link: "acme.com" })).toEqual([]);
    expect(columnsFrom({ ...about, link: "acme.com" }, PLAN, "someone").link).toBe("https://acme.com");
    expect(gapsAbout({ ...about, link: "acme" })).toHaveLength(1);
  });

  it("reads an X username however it was typed", () => {
    expect(handleOf("@ada")).toBe("ada");
    expect(handleOf("https://x.com/ada_dev")).toBe("ada_dev");
    expect(handleOf("not a handle")).toBeNull();
  });
});

describe("what an application is filed under", () => {
  it("takes the prize from the whole prize table", () => {
    expect(columnsFrom(about, PLAN, "someone").prize_estimate).toBe(1500);
  });

  /* A time with no zone beside it is a different moment to every reader. */
  it("writes the window with its hours and its zone", () => {
    expect(columnsFrom(about, PLAN, "someone").event_window).toBe("12 March 2027 10:00 – 26 March 2027 10:00 (GMT+3)");
  });

  /* The column refuses anything longer than eighty characters. */
  it("fits the longest window in its column", () => {
    const dates = { ...PLAN.dates, opens: "2027-09-12T10:00", judgingCloses: "2027-09-24T18:00" };

    expect(
      columnsFrom(about, { ...PLAN, zone: "Asia/Kathmandu", dates }, "someone").event_window.length,
    ).toBeLessThanOrEqual(80);
  });

  /* Clocks go forward in Berlin on 28 March 2027, so the offset has to be the
     one in force when the event starts rather than today's. */
  it("uses the offset in force on the day", () => {
    const from = (opens: string) =>
      columnsFrom(about, { ...PLAN, zone: "Europe/Berlin", dates: { ...PLAN.dates, opens, judgingCloses: "2027-04-20T18:00" } }, "someone").event_window;

    expect(from("2027-03-27T10:00")).toContain("(GMT+1)");
    expect(from("2027-03-29T10:00")).toContain("(GMT+2)");
  });
});

describe("which application may become a hackathon", () => {
  const approved = { status: "approved", plan: PLAN, contractId: null } as Application;

  /* One approval used twice would be a hackathon nobody read. */
  it("is an approved one that has not become a hackathon yet", () => {
    expect(isReady(approved)).toBe(true);
    expect(isReady({ ...approved, contractId: "C1" })).toBe(false);
    expect(isReady({ ...approved, status: "pending" })).toBe(false);
    expect(isReady({ ...approved, plan: null })).toBe(false);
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
