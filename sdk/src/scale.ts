/**
 * The scale scores are kept at, by everything that scores.
 *
 * None of it is on chain. It lives here because the AI review and the judges'
 * panel both use it, and a total means nothing between two scales.
 */

/** A score on one criterion, in tenths of a point: 235 is 23.5 out of a hundred. */
export const MAX_CRITERION_SCORE = 1_000;

/** Criterion weights are basis points and add up to this. */
export const WEIGHT_TOTAL_BPS = 10_000;

/** A whole card, held at full precision. Only the interface rounds. */
export const MAX_WEIGHTED_SCORE = MAX_CRITERION_SCORE * WEIGHT_TOTAL_BPS;
