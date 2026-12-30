import { describe, expect, it } from "vitest";

import {
  disordered,
  momentAt,
  screeningAfter,
  secondsAt,
  suggestedFrom,
  withStart,
  withSubmission,
} from "./hackathon-dates";

const START = "2027-01-10T10:00";
const ZONE = "Europe/Istanbul";
const now = secondsAt(START, ZONE);

describe("the dates a new hackathon is suggested", () => {
  /* An organizer who changes nothing has to be left with a schedule the
     contract takes, or the suggestion is one more thing to correct. */
  it("offers a week to build and a week to judge, already in order", () => {
    const dates = suggestedFrom(START);

    expect(dates.registrationCloses).toBe("2027-01-17T10:00");
    expect(dates.submissionCloses).toBe(dates.registrationCloses);
    expect(dates.judgingCloses).toBe("2027-01-24T10:00");
    expect(disordered(dates, now, ZONE)).toBeNull();
  });

  /* Filling the form in takes longer than a minute, and the suggested start
     used to turn into an error while somebody was still typing. */
  it("still takes today's start hours later", () => {
    expect(disordered(suggestedFrom(START), now + 5 * 3_600, ZONE)).toBeNull();
    expect(disordered(suggestedFrom(START), now + 2 * 86_400, ZONE)).toMatch(/past/);
  });

  /* An organizer in Istanbul may set the dates of an event in New York, and a
     clock read in the wrong zone would close submissions hours early. */
  it("reads the same clock as a different moment in each zone", () => {
    expect(secondsAt(START, "America/New_York") - secondsAt(START, ZONE)).toBe(8 * 3_600);
    expect(momentAt(secondsAt(START, ZONE), "America/New_York")).toBe("2027-01-10T02:00");
  });

  /* A date set by hand is a decision, and moving the start must not undo it. */
  it("carries untouched dates with the start and leaves chosen ones alone", () => {
    const chosen = { ...suggestedFrom(START), judgingCloses: "2027-02-20T18:00" };
    const moved = withStart(chosen, "2027-01-12T10:00");

    expect(moved.submissionCloses).toBe("2027-01-19T10:00");
    expect(moved.judgingCloses).toBe("2027-02-20T18:00");
  });

  it("keeps registration on the submission deadline until the two are parted", () => {
    const together = withSubmission(suggestedFrom(START), "2027-01-15T10:00");

    expect(together.registrationCloses).toBe("2027-01-15T10:00");

    const parted = { ...together, registrationCloses: "2027-01-12T10:00" };

    expect(withSubmission(parted, "2027-01-16T10:00").registrationCloses).toBe("2027-01-12T10:00");
  });

  /* The contract compares screening strictly against both of its neighbours, so
     judging may not end inside the minute written for it. */
  it("refuses judging that ends before the contract's screening minute is over", () => {
    const dates = { ...suggestedFrom(START), judgingCloses: "2027-01-17T10:01" };

    expect(screeningAfter(secondsAt(dates.submissionCloses, ZONE))).toBe(secondsAt(dates.judgingCloses, ZONE));
    expect(disordered(dates, now, ZONE)).toMatch(/judging/i);
    expect(disordered({ ...dates, judgingCloses: "2027-01-17T10:02" }, now, ZONE)).toBeNull();
  });
});
