/**
 * The AI pre review, as the panel reads it.
 *
 * Types and plain arithmetic only, so both the route and the browser can import
 * it. Nothing here reaches a database: the rows come through `/api/ai-review`,
 * which checks who is asking against the chain before reading them.
 */

export type Stage = "quick" | "deep";

export type Recommendation = "PASS" | "MANUAL_REVIEW" | "LOW_PRIORITY";

export interface AiCriterion {
  criterion: string;
  /** Tenths of a point, zero to a thousand, the same scale a judge scores on. */
  score: number;
  reason: string;
  evidence: string[];
  concerns: string[];
}

export interface AiReview {
  team: number;
  stage: Stage;
  status: "reviewed" | "declined" | "failed";
  /** At `MAX_WEIGHTED_SCORE` scale. Divided only when it is shown. */
  totalScore: number | null;
  confidence: "low" | "medium" | "high" | null;
  recommendation: Recommendation | null;
  report: string | null;
  strengths: string[];
  weaknesses: string[];
  missingInformation: string[];
  unread: string[];
  error: string | null;
  commitSha: string | null;
  model: string;
  reviewedAt: string;
  criteria: AiCriterion[];
}

export interface AiRun {
  id: string;
  stage: Stage;
  /** Null when the run covered every valid submission. */
  teams: number[] | null;
  status: "queued" | "running" | "finished" | "failed";
  total: number;
  done: number;
  error: string | null;
  requestedAt: string;
  finishedAt: string | null;
}

export type AiPanel =
  | { access: "signed-out" }
  | { access: "denied" }
  | {
      access: "granted";
      shortlistSize: number | null;
      runs: AiRun[];
      reviews: AiReview[];
    };

/** The scale of a whole card: a thousand tenths times ten thousand. */
const MAX_WEIGHTED_SCORE = 1_000 * 10_000;

/**
 * A weighted total out of a hundred, for reading only.
 *
 * The one place this total is divided, and it is the interface: the stored
 * number keeps full precision, like a judge's.
 */
export function outOfHundred(total: number): number {
  return Math.round((total / MAX_WEIGHTED_SCORE) * 1000) / 10;
}

/**
 * The quick reviews in ranking order.
 *
 * Reviewed projects by total, highest first. Ties are broken by team number so
 * the order is the same on every screen. Projects with no score follow, because
 * a refusal or an unreadable answer is something a judge has to read by hand,
 * not something at the bottom of a ranking it was never placed in.
 */
export function ranked(reviews: readonly AiReview[], stage: Stage = "quick"): AiReview[] {
  return reviews
    .filter((review) => review.stage === stage)
    .sort((a, b) => {
      if (a.totalScore === null || b.totalScore === null) {
        return a.totalScore === null ? (b.totalScore === null ? a.team - b.team : 1) : -1;
      }

      return b.totalScore - a.totalScore || a.team - b.team;
    });
}

/** The teams that passed the first stage: the top `size` of the quick ranking. */
export function shortlistOf(reviews: readonly AiReview[], size: number | null): Set<number> {
  if (size === null) {
    return new Set();
  }

  return new Set(
    ranked(reviews)
      .filter((review) => review.totalScore !== null)
      .slice(0, size)
      .map((review) => review.team),
  );
}

/**
 * The run a chained flow just asked for, told apart from the ones before it.
 *
 * A hackathon is reviewed more than once — a quick pass, a correction, a
 * second deep read — so "the newest run of this stage" is not the same
 * question as "the run I started". The caller records which run ids existed
 * at the moment it pressed the button; the new one is the newest that was not
 * among them. Before the panel has reloaded, that is nothing at all, which is
 * the honest answer and not an error: a flow that mistook last week's
 * finished run for its own would report a run complete that had not begun.
 */
export function startedRun(
  runs: readonly AiRun[],
  stage: Stage,
  seen: readonly string[],
): AiRun | null {
  return runs.find((run) => run.stage === stage && !seen.includes(run.id)) ?? null;
}

/**
 * Every project's best reading: the deep one where there is one, the quick one
 * otherwise. A reading without a score only stands in when there is no other.
 */
export function bestReviews(reviews: readonly AiReview[]): Map<number, AiReview> {
  const best = new Map<number, AiReview>();

  for (const review of reviews) {
    const held = best.get(review.team);

    if (
      held === undefined ||
      (review.totalScore !== null && (held.totalScore === null || review.stage === "deep"))
    ) {
      best.set(review.team, review);
    }
  }

  return best;
}

/**
 * The projects in the AI review's order, best first and unscored last.
 *
 * The collection service hands in an undecided track by the same rule
 * (`orderOf` in `backend/sealer/src/ai.ts`). The list a judge is warned about
 * has to be the list that is then used, so the two change together.
 */
export function aiOrder(teams: readonly number[], best: ReadonlyMap<number, AiReview>): number[] {
  const total = (team: number) => best.get(team)?.totalScore ?? -1;

  return [...teams].sort((a, b) => total(b) - total(a) || a - b);
}
