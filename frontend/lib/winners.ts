/**
 * Picking winners, and keeping the pick honest with the scores behind it.
 *
 * The contract ranks by score and nothing else, so a judge's pick only means
 * something if their own scores say the same. A judge who puts a project on 99
 * first and one on 100 second has written two answers, and the chain would
 * quietly keep the second. So the order is checked against the card totals
 * before anything is signed, while the scores can still be fixed: once a card
 * is sealed it cannot be replaced.
 */

/** How many places one track pays, from the frozen prize table. */
export function placesFor(tiers: readonly { track: string; rank: number }[], track: string): number {
  return tiers.filter((tier) => tier.track === track).length;
}

/** Marks out of each criterion's weight, from an AI review's tenths. */
export function marksFromAi(
  scores: readonly { criterion: string; score: number }[],
  criteria: readonly { id: string; weightBps: number }[],
): Record<string, number> {
  return Object.fromEntries(
    criteria.map((criterion) => {
      const given = scores.find((one) => one.criterion === criterion.id)?.score ?? 0;
      const worth = criterion.weightBps / 100;

      /* One decimal, which is what the form lets a judge type back. */
      return [criterion.id, Math.round((given / 1_000) * worth * 10) / 10];
    }),
  );
}

/** A card's total out of a hundred, from its marks. */
export function totalOf(marks: Record<string, number>): number {
  return Math.round(Object.values(marks).reduce((sum, mark) => sum + mark, 0) * 10) / 10;
}

export interface Conflict {
  /** The project placed higher. */
  above: number;
  /** The project placed lower, though its total is higher. */
  below: number;
}

/**
 * Every pair the order puts the wrong way round.
 *
 * A tie is not a conflict: two projects a judge scored the same can stand in
 * either order, and the contract's tie break chain settles them.
 */
export function orderConflicts(order: readonly number[], totals: ReadonlyMap<number, number>): Conflict[] {
  const conflicts: Conflict[] = [];

  for (let high = 0; high < order.length; high += 1) {
    for (let low = high + 1; low < order.length; low += 1) {
      const above = order[high]!;
      const below = order[low]!;

      if ((totals.get(above) ?? 0) < (totals.get(below) ?? 0)) {
        conflicts.push({ above, below });
      }
    }
  }

  return conflicts;
}

/**
 * The projects that reach the winner's list on one track.
 *
 * As many as the track pays, best first by the AI's total, preferring a deep
 * review over a quick one for the same project. A project the AI could not
 * score is left out: it has no number to be ranked by, and the judge can
 * still score it by hand.
 */
export function finalistsOf(
  reviews: readonly { team: number; stage: "quick" | "deep"; totalScore: number | null }[],
  track: string,
  trackOf: (team: number) => string,
  places: number,
): number[] {
  const best = new Map<number, number>();

  for (const review of reviews) {
    if (review.totalScore === null || trackOf(review.team) !== track) {
      continue;
    }

    if (review.stage === "deep" || !best.has(review.team)) {
      best.set(review.team, review.totalScore);
    }
  }

  return [...best.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, places)
    .map(([team]) => team);
}
