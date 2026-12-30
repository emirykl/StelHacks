import { describe, expect, it } from "vitest";

import { orderOf } from "../src/ai.js";

describe("the order handed in when the judges chose nobody", () => {
  /** The wrong way round here is the wrong person paid. */
  it("puts the best scored project first", () => {
    expect(
      orderOf([1, 2, 3], [
        { team: 1, stage: "quick", total: 40 },
        { team: 2, stage: "quick", total: 90 },
        { team: 3, stage: "quick", total: 70 },
      ]),
    ).toEqual([2, 3, 1]);
  });

  /** Whichever row the database returned first must not decide a prize. */
  it("trusts the deep read over the quick one, in either row order", () => {
    const quick = { team: 1, stage: "quick", total: 90 } as const;
    const deep = { team: 1, stage: "deep", total: 30 } as const;
    const other = { team: 2, stage: "quick", total: 50 } as const;

    expect(orderOf([1, 2], [quick, deep, other])).toEqual([2, 1]);
    expect(orderOf([1, 2], [deep, quick, other])).toEqual([2, 1]);
  });

  /** The contract refuses a list with an empty place, which would hold the whole prize pool. */
  it("keeps a project the AI could not score, at the end", () => {
    expect(orderOf([1, 2], [{ team: 1, stage: "quick", total: null }, { team: 2, stage: "quick", total: 10 }])).toEqual([2, 1]);
  });

  /** A project ruled out keeps its review, and must not be paid for it. */
  it("leaves out anything that is not standing", () => {
    expect(orderOf([2], [{ team: 1, stage: "quick", total: 99 }, { team: 2, stage: "quick", total: 10 }])).toEqual([2]);
  });

  it("answers nothing when nothing was scored", () => {
    expect(orderOf([1, 2], [])).toBeNull();
  });
});
