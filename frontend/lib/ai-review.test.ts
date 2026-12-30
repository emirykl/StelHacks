import { describe, expect, it } from "vitest";

import { outOfHundred, ranked, shortlistOf, startedRun, unverifiedIn, type AiReview, type AiRun } from "./ai-review";

function review(team: number, totalScore: number | null, stage: AiReview["stage"] = "quick"): AiReview {
  return {
    team,
    stage,
    status: totalScore === null ? "declined" : "reviewed",
    totalScore,
    confidence: totalScore === null ? null : "medium",
    recommendation: totalScore === null ? null : "PASS",
    report: null,
    strengths: [],
    weaknesses: [],
    missingInformation: [],
    unread: [],
    error: null,
    commitSha: null,
    model: "claude-opus-5-5",
    reviewedAt: "2026-09-29T00:00:00Z",
    criteria: [],
  };
}

describe("the AI ranking", () => {
  /** Two screens drawing the same ranking in different orders would have two
   * judges disagreeing about who was fifth for no reason at all. */
  it("orders by total and breaks ties by team, the same on every screen", () => {
    const order = ranked([review(4, 500_000), review(2, 700_000), review(1, 500_000)]).map((one) => one.team);

    expect(order).toEqual([2, 1, 4]);
  });

  /** A project the AI declined is one a judge has to read by hand. Ranking it
   * last among the scored would say the AI judged it worst, which it never did. */
  it("lists projects the AI could not score after the ranking, not inside it", () => {
    const order = ranked([review(3, null), review(1, 200_000), review(2, 900_000)]).map((one) => one.team);

    expect(order).toEqual([2, 1, 3]);
  });

  it("keeps the quick and the deep reviews apart", () => {
    expect(ranked([review(1, 100, "deep"), review(2, 200)]).map((one) => one.team)).toEqual([2]);
  });
});

describe("the shortlist", () => {
  it("is the top of the quick ranking, and marks nothing until a size is set", () => {
    const reviews = [review(1, 900_000), review(2, 800_000), review(3, 700_000)];

    expect(shortlistOf(reviews, null)).toEqual(new Set());
    expect(shortlistOf(reviews, 2)).toEqual(new Set([1, 2]));
  });

  /** Filling a shortlist of twenty with a declined project would pass it on
   * the strength of a score it does not have. */
  it("never passes a project the AI did not score", () => {
    expect(shortlistOf([review(1, 900_000), review(2, null)], 2)).toEqual(new Set([1]));
  });

  const rubric = [
    { id: "technical", weightBps: 6_000 },
    { id: "usability", weightBps: 4_000 },
  ];

  function scored(team: number, marks: Record<string, number>): AiReview {
    const criteria = Object.entries(marks).map(([criterion, score]) => ({
      criterion,
      score,
      reason: "",
      evidence: [],
      concerns: [],
    }));
    const total = rubric.reduce((sum, one) => sum + (marks[one.id] ?? 0) * one.weightBps, 0);

    return { ...review(team, total), criteria };
  }

  /** A project whose screens the AI could not open would otherwise be cut for
   * a part nobody read, which is a verdict the review never gave. */
  it("also passes a project that is below the line only because part of it could not be seen", () => {
    const reviews = [
      scored(1, { technical: 800, usability: 800 }),
      scored(2, { technical: 700, usability: 700 }),
      scored(3, { technical: 650, usability: 650 }),
      scored(4, { technical: 750 }),
      scored(5, { technical: 400 }),
    ];

    expect(shortlistOf(reviews, 2, () => rubric)).toEqual(new Set([1, 2, 4]));
    expect(unverifiedIn(reviews[3]!, rubric).map((one) => one.id)).toEqual(["usability"]);
    expect(unverifiedIn(reviews[0]!, rubric)).toEqual([]);
  });
});

describe("the total, as it is read", () => {
  /** The stored total keeps full precision; this is the only place it is
   * divided, and it keeps one decimal so close projects do not look equal. */
  it("reads a MAX_WEIGHTED_SCORE total out of a hundred to one decimal", () => {
    expect(outOfHundred(10_000_000)).toBe(100);
    expect(outOfHundred(6_425_000)).toBe(64.3);
  });
});

describe("the run a chained flow started", () => {
  function run(id: string, stage: AiRun["stage"], status: AiRun["status"]): AiRun {
    return {
      id,
      stage,
      teams: null,
      status,
      total: 10,
      done: status === "finished" ? 10 : 0,
      error: null,
      requestedAt: "2026-12-12T10:00:00.000Z",
      finishedAt: status === "finished" ? "2026-12-12T10:30:00.000Z" : null,
    };
  }

  it("is the one that was not there when the button was pressed", () => {
    const before = [run("older", "quick", "finished")];
    const after = [run("mine", "quick", "running"), ...before];

    expect(startedRun(after, "quick", before.map((one) => one.id))?.id).toBe("mine");
  });

  it("is nothing until the panel has reloaded, rather than the run before it", () => {
    /* The dangerous answer here is "older": a flow that took a previously
       finished run for its own would report a quick pass complete the
       instant it was asked for, and hand a deep review a ranking built from
       last week's scores. */
    const before = [run("older", "quick", "finished")];

    expect(startedRun(before, "quick", before.map((one) => one.id))).toBe(null);
  });

  it("does not mistake a run of the other stage for its own", () => {
    const runs = [run("deep-one", "deep", "running"), run("older", "quick", "finished")];

    expect(startedRun(runs, "quick", ["older"])).toBe(null);
    expect(startedRun(runs, "deep", ["older"])?.id).toBe("deep-one");
  });

  it("finds the first run when nothing came before it", () => {
    const runs = [run("first", "quick", "queued")];

    expect(startedRun(runs, "quick", [])?.id).toBe("first");
  });
});
