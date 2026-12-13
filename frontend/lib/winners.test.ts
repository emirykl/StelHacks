import { describe, expect, it } from "vitest";

import { finalistsOf, marksFromAi, orderConflicts, placesFor, totalOf } from "./winners";

describe("the order a judge picks", () => {
  /* The case that started it: 99 placed first, 100 second. The chain ranks by
     score, so the pick would silently not be what counts. */
  it("is refused when a lower score is placed above a higher one", () => {
    const totals = new Map([
      [1, 99],
      [2, 100],
    ]);

    expect(orderConflicts([1, 2], totals)).toEqual([{ above: 1, below: 2 }]);
  });

  it("is accepted when it follows the scores", () => {
    const totals = new Map([
      [1, 100],
      [2, 99],
      [3, 40],
    ]);

    expect(orderConflicts([1, 2, 3], totals)).toEqual([]);
  });

  /* Two projects on the same total may stand either way; the tie break chain
     the rules froze settles them. */
  it("lets a tie stand in either order", () => {
    const totals = new Map([
      [1, 80],
      [2, 80],
    ]);

    expect(orderConflicts([2, 1], totals)).toEqual([]);
  });

  it("names every pair that is the wrong way round, not only the first", () => {
    const totals = new Map([
      [1, 10],
      [2, 20],
      [3, 30],
    ]);

    expect(orderConflicts([1, 2, 3], totals)).toHaveLength(3);
  });
});

describe("the AI's scores, as marks a judge can adjust", () => {
  /* 23.5 out of a hundred on a criterion worth forty is 9.4 of the forty. */
  it("turn tenths into marks out of each criterion's weight", () => {
    const marks = marksFromAi(
      [
        { criterion: "technical", score: 235 },
        { criterion: "novelty", score: 1_000 },
      ],
      [
        { id: "technical", weightBps: 4_000 },
        { id: "novelty", weightBps: 6_000 },
      ],
    );

    expect(marks).toEqual({ technical: 9.4, novelty: 60 });
    expect(totalOf(marks)).toBe(69.4);
  });

  it("start a criterion the AI did not score at zero rather than leaving it out", () => {
    expect(marksFromAi([], [{ id: "technical", weightBps: 10_000 }])).toEqual({ technical: 0 });
  });
});

describe("the winner's list", () => {
  const tiers = [
    { track: "payments", rank: 1 },
    { track: "payments", rank: 2 },
    { track: "defi", rank: 1 },
  ];

  it("is as long as the track pays", () => {
    expect(placesFor(tiers, "payments")).toBe(2);
    expect(placesFor(tiers, "defi")).toBe(1);
  });

  /* A deep review is the closer read, and the judge asked for it. */
  it("ranks by the deep review where there is one", () => {
    const reviews = [
      { team: 1, stage: "quick" as const, totalScore: 9_000_000 },
      { team: 1, stage: "deep" as const, totalScore: 3_000_000 },
      { team: 2, stage: "quick" as const, totalScore: 5_000_000 },
    ];

    expect(finalistsOf(reviews, "payments", () => "payments", 2)).toEqual([2, 1]);
  });

  it("keeps to its own track and leaves out projects the AI could not score", () => {
    const reviews = [
      { team: 1, stage: "quick" as const, totalScore: 9_000_000 },
      { team: 2, stage: "quick" as const, totalScore: null },
      { team: 3, stage: "quick" as const, totalScore: 8_000_000 },
    ];
    const trackOf = (team: number) => (team === 3 ? "defi" : "payments");

    expect(finalistsOf(reviews, "payments", trackOf, 3)).toEqual([1]);
  });
});
