import { describe, expect, it } from "vitest";

import { carryForward, moveProblem, movesFor, orderProblem, type Moveable } from "./schedule";

/**
 * The two rules an organizer meets when a hackathon runs late.
 *
 * Both exist because the contract answers the same questions far too late. It
 * revalidates the whole schedule after a move and refuses with a number, which
 * reaches somebody as a failed transaction minutes after they signed for it.
 * These are the same conditions, asked while the date is still being typed.
 */

const HOUR = 3_600;
const DAY = 24 * HOUR;

/** A running hackathon, with the vote enabled and nothing passed yet. */
function schedule(): Moveable[] {
  return [
    { at: 0, name: "Registration closes", moment: 10 * DAY, timesMoved: 0, secondsAdded: 0 },
    { at: 1, name: "Build deadline", moment: 12 * DAY, timesMoved: 0, secondsAdded: 0 },
    { at: 2, name: "Eligibility review ends", moment: 14 * DAY, timesMoved: 0, secondsAdded: 0 },
    { at: 3, name: "Judging ends", moment: 18 * DAY, timesMoved: 0, secondsAdded: 0 },
    { at: 4, name: "Community vote closes", moment: 17 * DAY, timesMoved: 0, secondsAdded: 0 },
    { at: 5, name: "Community vote opens", moment: 14 * DAY, timesMoved: 0, secondsAdded: 0 },
  ];
}

describe("telling an organizer a moment will be refused", () => {
  it("takes a build deadline that stays inside its window", () => {
    expect(orderProblem(1, 13 * DAY, schedule())).toBeNull();
  });

  it("refuses a build deadline pushed past the eligibility review", () => {
    expect(orderProblem(1, 15 * DAY, schedule())).toMatch(/eligibility review/i);
  });

  /**
   * The contract allows these two to land on the same moment, so the warning
   * has to as well. A check stricter than the thing it is warning about sends
   * somebody looking for a problem that is not there.
   */
  it("allows sign-ups to close exactly on the build deadline", () => {
    expect(orderProblem(0, 12 * DAY, schedule())).toBeNull();
  });

  it("refuses sign-ups closing after the build deadline", () => {
    expect(orderProblem(0, 13 * DAY, schedule())).toMatch(/build deadline/i);
  });

  /**
   * The case that made the vote's opening movable in the first place: a vote
   * cannot open before the round it follows has finished.
   */
  it("refuses a vote that opens before the eligibility review ends", () => {
    expect(orderProblem(5, 13 * DAY, schedule())).toMatch(/eligibility review/i);
  });

  it("refuses a vote that closes after judging has ended", () => {
    expect(orderProblem(4, 19 * DAY, schedule())).toMatch(/judging/i);
  });

  it("allows a vote that closes exactly when judging does", () => {
    expect(orderProblem(4, 18 * DAY, schedule())).toBeNull();
  });
});

describe("carrying a move through to the deadlines after it", () => {
  const now = 9 * DAY;

  it("moves everything later by the same amount, keeping the gaps", () => {
    const moves = carryForward(1, 13 * DAY, schedule(), now);

    expect(moves).toEqual([
      { deadline: 1, movedTo: 13 * DAY },
      { deadline: 2, movedTo: 15 * DAY },
      { deadline: 5, movedTo: 15 * DAY },
      { deadline: 4, movedTo: 18 * DAY },
      { deadline: 3, movedTo: 19 * DAY },
    ]);
  });

  /**
   * Ordered by the moment each deadline holds rather than by its number. The
   * vote sits between the eligibility review and the end of judging while being
   * numbered after both, so numbering would put the run out of sequence.
   */
  it("leaves sign-ups alone when a later deadline is the one moving", () => {
    const moves = carryForward(1, 13 * DAY, schedule(), now);

    expect(moves.some((move) => move.deadline === 0)).toBe(false);
  });

  /**
   * A deadline that has passed cannot be moved at all, and naming it would
   * take the whole run down with it.
   */
  it("leaves a deadline that has already passed out of the run", () => {
    const moves = carryForward(1, 13 * DAY, schedule(), 13 * DAY - HOUR);

    expect(moves.some((move) => move.deadline === 2)).toBe(true);
    expect(moves.some((move) => move.deadline === 0)).toBe(false);
  });

  /** A hackathon with no community vote has no vote moments to move. */
  it("skips the vote when the rules never enabled one", () => {
    const withoutVote = schedule().map((deadline) =>
      deadline.at === 4 || deadline.at === 5 ? { ...deadline, moment: 0 } : deadline,
    );

    const moves = carryForward(1, 13 * DAY, withoutVote, now);

    expect(moves.map((move) => move.deadline)).toEqual([1, 2, 3]);
  });

  it("does nothing when the moment is not actually later", () => {
    expect(carryForward(1, 11 * DAY, schedule(), now)).toEqual([]);
  });
});

describe("refusing a move before anybody signs for it", () => {
  const allowance = { times: 2, seconds: 7 * DAY };
  const now = DAY;

  it("takes a carried run that keeps every deadline inside its allowance", () => {
    expect(moveProblem(0, 11 * DAY, { deadlines: schedule(), allowance }, true, now)).toBeNull();
  });

  /**
   * The case that reached the wallet before this existed. A carried run keeps
   * the order, so nothing warned, and the contract refused the whole thing
   * because a later deadline had no moves left.
   */
  it("refuses a carried run when a later deadline has spent its moves", () => {
    const deadlines = schedule().map((deadline) =>
      deadline.at === 3 ? { ...deadline, timesMoved: 2 } : deadline,
    );

    expect(moveProblem(0, 11 * DAY, { deadlines, allowance }, true, now)).toMatch(/judging ends/i);
  });

  it("refuses a carried run that would take a later deadline past its budget", () => {
    const deadlines = schedule().map((deadline) =>
      deadline.at === 2 ? { ...deadline, timesMoved: 1, secondsAdded: 6 * DAY } : deadline,
    );

    expect(moveProblem(0, 12 * DAY, { deadlines, allowance }, true, now)).toMatch(
      /eligibility review/i,
    );
  });

  it("refuses a single move that overtakes the deadline after it", () => {
    expect(moveProblem(0, 13 * DAY, { deadlines: schedule(), allowance }, false, now)).toMatch(
      /build deadline/i,
    );
  });

  /**
   * New hackathons have a screening stage of one minute and no row showing it,
   * so a longer build window must not be refused over it.
   */
  it("takes a hidden screening minute along with the build deadline", () => {
    const deadlines = schedule()
      .filter((deadline) => deadline.at < 4)
      .map((deadline) => (deadline.at === 2 ? { ...deadline, moment: 12 * DAY + 60 } : deadline));

    expect(movesFor(1, 13 * DAY, deadlines, false, now)).toEqual([
      { deadline: 1, movedTo: 13 * DAY },
      { deadline: 2, movedTo: 13 * DAY + 60 },
    ]);
    expect(moveProblem(1, 13 * DAY, { deadlines, allowance }, false, now)).toBeNull();
    expect(moveProblem(1, 18 * DAY, { deadlines, allowance }, false, now)).toMatch(/judging/i);
  });

  it("refuses moving a deadline earlier", () => {
    expect(moveProblem(1, 11 * DAY, { deadlines: schedule(), allowance }, true, now)).toMatch(
      /more time/i,
    );
  });

  it("refuses a moment that has already gone", () => {
    expect(moveProblem(1, now, { deadlines: schedule(), allowance }, true, now)).toMatch(/now/i);
  });
});
