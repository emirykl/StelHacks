/**
 * The AI review's order for one track, for when its judges chose nobody.
 *
 * Pure arithmetic over rows already read, so what decides a prize can be tested
 * without a network. The judges' panel sorts its list by the same rule
 * (`aiOrder` in `frontend/lib/ai-review.ts`), because the order they are warned
 * about has to be the order that is then handed in.
 */

export interface Reviewed {
  team: number;
  stage: "quick" | "deep";
  /** At the contract's weighted scale, or null when the review has no score. */
  total: number | null;
}

/**
 * Every project standing on the track, best first.
 *
 * The deep read counts where there is one, being the closer reading of the same
 * project. A project the AI could not score goes last rather than missing: the
 * contract wants every place filled while a project stands ready for it, and a
 * track of two entries with one unreadable repository still has two prizes.
 *
 * Null when nothing on the track has a score. An order made only of team
 * numbers would be a prize decided by who registered first.
 */
export function orderOf(teams: readonly number[], reviews: readonly Reviewed[]): number[] | null {
  const best = new Map<number, number>();

  for (const review of reviews) {
    if (review.total !== null && (review.stage === "deep" || !best.has(review.team))) {
      best.set(review.team, review.total);
    }
  }

  if (!teams.some((team) => best.has(team))) {
    return null;
  }

  return [...teams].sort((a, b) => (best.get(b) ?? -1) - (best.get(a) ?? -1) || a - b);
}
