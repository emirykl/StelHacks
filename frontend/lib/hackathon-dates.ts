import { fieldsAt, momentIn } from "./time-zone";

/**
 * The dates a new hackathon is suggested, and what may be wrong with them.
 *
 * Every value is a wall clock with no zone, which is what a date box reads and
 * writes; the zone the organizer chose is passed beside it whenever a clock has
 * to become a moment. Strings of that one fixed width sort the way the instants
 * do, so the order is checked by comparing them as they are.
 */

export interface Dates {
  opens: string;
  registrationCloses: string;
  submissionCloses: string;
  judgingCloses: string;
}

const BUILD_DAYS = 7;
const JUDGED_BY_DAYS = 14;

/**
 * How long the contract's screening stage lasts, in seconds.
 *
 * The form no longer asks for one, and the contract still insists that
 * screening ends strictly after submissions do. A minute is the smallest gap a
 * date box can show, so that is what is written.
 */
const SCREENING_SECONDS = 60;

export function screeningAfter(submissionCloses: number): number {
  return submissionCloses + SCREENING_SECONDS;
}

/** A week to build and a week to judge, counted from the start. */
export function suggestedFrom(opens: string): Dates {
  return {
    opens,
    registrationCloses: daysAfter(opens, BUILD_DAYS),
    submissionCloses: daysAfter(opens, BUILD_DAYS),
    judgingCloses: daysAfter(opens, JUDGED_BY_DAYS),
  };
}

/** Moves the start, and with it every date nobody has changed by hand. */
export function withStart(dates: Dates, opens: string): Dates {
  if (opens.length === 0 || dates.opens.length === 0) {
    return { ...dates, opens };
  }

  const was = suggestedFrom(dates.opens);
  const next = suggestedFrom(opens);
  const follow = (field: keyof Dates) => (dates[field] === was[field] ? next[field] : dates[field]);

  return {
    opens,
    registrationCloses: follow("registrationCloses"),
    submissionCloses: follow("submissionCloses"),
    judgingCloses: follow("judgingCloses"),
  };
}

/** Moves the submission deadline, and registration too while the two are one date. */
export function withSubmission(dates: Dates, submissionCloses: string): Dates {
  return {
    ...dates,
    submissionCloses,
    registrationCloses:
      dates.registrationCloses === dates.submissionCloses
        ? submissionCloses
        : dates.registrationCloses,
  };
}

/**
 * The first thing wrong with the order, or nothing.
 *
 * The contract refuses a schedule that runs backwards and says only
 * `ScheduleInvalid`, after a deployment and a signature. These are the same
 * comparisons made before either.
 *
 * `now` is given for a new hackathon only. The contract never compares the
 * schedule with the clock, so an event whose registration has already closed
 * would lock, take its prize money and admit nobody. A start earlier today is
 * fine and is what the form suggests: registration is simply open from the
 * moment the event is published.
 */
export function disordered(dates: Dates, now: number | null, zone: string): string | null {
  const { opens, registrationCloses, submissionCloses, judgingCloses } = dates;

  if ([opens, registrationCloses, submissionCloses, judgingCloses].some((at) => !at)) {
    return "Every date needs a day and a time.";
  }

  if (now !== null && opens.slice(0, 10) < momentAt(now, zone).slice(0, 10)) {
    return "The start date is in the past.";
  }

  if (registrationCloses <= opens) {
    return "Registration has to close after the start.";
  }

  if (now !== null && secondsAt(registrationCloses, zone) <= now) {
    return "Registration would already be closed.";
  }

  if (submissionCloses < registrationCloses) {
    return "Submissions cannot close before registration.";
  }

  if (secondsAt(judgingCloses, zone) <= screeningAfter(secondsAt(submissionCloses, zone))) {
    return "Judging has to end after submissions close.";
  }

  return null;
}

/** An instant, as the wall clock a date box shows for it in a zone. */
export function momentAt(seconds: number, zone: string): string {
  const at = fieldsAt(seconds, zone);
  const two = (value: number) => String(value).padStart(2, "0");

  return `${at.year}-${two(at.month)}-${two(at.day)}T${two(at.hour)}:${two(at.minute)}`;
}

/** The instant a wall clock in a zone stands for. */
export function secondsAt(value: string, zone: string): number {
  return momentIn(value, zone);
}

/* Counted on the calendar as written, so a clock change in between does not
   move the hour. */
function daysAfter(local: string, days: number): string {
  return momentAt(momentIn(local, "UTC") + days * 86_400, "UTC");
}
