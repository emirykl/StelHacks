import { describe, expect, it } from "vitest";

import { AI_LEAD_SECONDS, cardsFrom, timeToSeal, type ReviewedCriterion } from "../src/ai.js";

const SEALER = "GSEALER";
const rubric = ["technical", "novelty"];

function row(team: number, stage: "quick" | "deep", criterion: string, score: number): ReviewedCriterion {
  return { team, stage, criterion, score };
}

describe("the cards the AI stands in with", () => {
  /* A deep review is the closer read, and a judge asked for it on purpose. */
  it("prefer the deep review when a team has both", () => {
    const cards = cardsFrom(
      SEALER,
      [
        row(1, "quick", "technical", 400),
        row(1, "quick", "novelty", 400),
        row(1, "deep", "technical", 750),
        row(1, "deep", "novelty", 600),
      ],
      () => rubric,
    );

    expect(cards).toEqual([
      {
        judge: SEALER,
        team: 1,
        scores: [
          { criterion: "technical", score: 750 },
          { criterion: "novelty", score: 600 },
        ],
      },
    ]);
  });

  /* The contract refuses an incomplete card at the reveal, after the root can
     no longer be rebuilt. */
  it("leave out a team whose review misses a criterion", () => {
    const cards = cardsFrom(SEALER, [row(2, "quick", "technical", 500)], () => rubric);

    expect(cards).toEqual([]);
  });

  it("fall back to the quick review when the deep one is incomplete", () => {
    const cards = cardsFrom(
      SEALER,
      [
        row(3, "deep", "technical", 900),
        row(3, "quick", "technical", 500),
        row(3, "quick", "novelty", 450),
      ],
      () => rubric,
    );

    expect(cards[0]?.scores).toEqual([
      { criterion: "technical", score: 500 },
      { criterion: "novelty", score: 450 },
    ]);
  });

  /* Hashed the way a judge's card is, which is in the rubric's order. */
  it("write scores in the rubric's order whatever order they were read in", () => {
    const cards = cardsFrom(
      SEALER,
      [row(4, "quick", "novelty", 100), row(4, "quick", "technical", 200)],
      () => rubric,
    );

    expect(cards[0]?.scores.map((one) => one.criterion)).toEqual(rubric);
  });

  it("skip a team whose track has no rubric to score against", () => {
    expect(cardsFrom(SEALER, [row(5, "quick", "technical", 1)], () => null)).toEqual([]);
  });
});

describe("when the AI root goes on chain", () => {
  const closes = 1_000_000;

  it("waits until the last hour", () => {
    expect(timeToSeal(closes - AI_LEAD_SECONDS - 1, closes)).toBe(false);
    expect(timeToSeal(closes - AI_LEAD_SECONDS, closes)).toBe(true);
  });

  /* After the close the contract refuses it, and it should: the scores could
     then be written knowing whose seat they fill. */
  it("stops once judging has closed", () => {
    expect(timeToSeal(closes, closes)).toBe(false);
  });
});
