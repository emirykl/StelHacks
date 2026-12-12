import type { Scorecard } from "@stelhacks/sdk";

/**
 * The AI review's scores, shaped as the cards that may stand in for a judge.
 *
 * Only for an event whose frozen rules say the AI stands in. The cards are
 * sealed under their own root before judging closes, so the scores that will
 * fill an empty seat were fixed while nobody knew which seats would be empty,
 * and opened at the reveal beside the judges' own.
 */

/** How long before judging closes the AI root goes on chain. */
//
// An hour rather than the last minute. The rounds run on a schedule that can
// slip by several minutes, and a root that misses the deadline is refused for
// good: the empty seats would then stay empty at an event that promised
// otherwise. Reviews finished inside the last hour are not counted, which is
// the cost of keeping that promise.
export const AI_LEAD_SECONDS = 60 * 60;

export interface ReviewedCriterion {
  team: number;
  stage: "quick" | "deep";
  criterion: string;
  score: number;
}

/**
 * One card per team the AI scored on every criterion of its rubric.
 *
 * A deep review is preferred over a quick one, because it is the closer read
 * and a judge asked for it on purpose. A team whose review misses a criterion
 * gets no card rather than a card with a gap: the contract refuses an
 * incomplete card at the reveal, and by then the root cannot be rebuilt.
 *
 * Scores follow the rubric's own order, which is the order a judge's card is
 * written in, so the two are hashed the same way.
 */
export function cardsFrom(
  author: string,
  reviewed: readonly ReviewedCriterion[],
  rubricOf: (team: number) => readonly string[] | null,
): Scorecard[] {
  const byTeam = new Map<number, Map<"quick" | "deep", Map<string, number>>>();

  for (const row of reviewed) {
    const stages = byTeam.get(row.team) ?? new Map();
    const scores = stages.get(row.stage) ?? new Map<string, number>();
    scores.set(row.criterion, row.score);
    stages.set(row.stage, scores);
    byTeam.set(row.team, stages);
  }

  const cards: Scorecard[] = [];

  for (const team of [...byTeam.keys()].sort((a, b) => a - b)) {
    const rubric = rubricOf(team);

    if (rubric === null || rubric.length === 0) {
      continue;
    }

    const stages = byTeam.get(team)!;
    const chosen = [stages.get("deep"), stages.get("quick")].find(
      (scores) => scores !== undefined && rubric.every((criterion) => scores.has(criterion)),
    );

    if (chosen === undefined) {
      continue;
    }

    cards.push({
      judge: author,
      team,
      scores: rubric.map((criterion) => ({ criterion, score: chosen.get(criterion)! })),
    });
  }

  return cards;
}

/** Whether this is the moment to seal: inside the lead, and not yet closed. */
export function timeToSeal(nowSeconds: number, closesAt: number): boolean {
  return nowSeconds < closesAt && closesAt - nowSeconds <= AI_LEAD_SECONDS;
}
