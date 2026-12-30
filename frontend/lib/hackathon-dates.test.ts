import { describe, expect, it } from "vitest";

import {
  disordered,
  screeningAfter,
  secondsAt,
  suggestedFrom,
  withStart,
  withSubmission,
} from "./hackathon-dates";

const START = "2027-01-10T10:00";
const now = secondsAt(START);

describe("the dates a new hackathon is suggested", () => {
  /* An organizer who changes nothing has to be left with a schedule the
     contract takes, or the suggestion is one more thing to correct. */
  it("offers a week to build and a week to judge, already in order", () => {
    const dates = suggestedFrom(START);

    expect(dates.registrationCloses).toBe("2027-01-17T10:00");
    expect(dates.submissionCloses).toBe(dates.registrationCloses);
    expect(dates.judgingCloses).toBe("2027-01-24T10:00");
    expect(disordered(dates, now)).toBeNull();
  });

  /* Filling the form in takes longer than a minute, and the suggested start
     used to turn into an error while somebody was still typing. */
  it("still takes today's start hours later", () => {
    expect(disordered(suggestedFrom(START), now + 5 * 3_600)).toBeNull();
    expect(disordered(suggestedFrom(START), now + 2 * 86_400)).toMatch(/past/);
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

    expect(screeningAfter(secondsAt(dates.submissionCloses))).toBe(secondsAt(dates.judgingCloses));
    expect(disordered(dates, now)).toMatch(/judging/i);
    expect(disordered({ ...dates, judgingCloses: "2027-01-17T10:02" }, now)).toBeNull();
  });
});
