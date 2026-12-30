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
  /** Zero to a hundred, the contract's per criterion scale. */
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
  /** Only the criteria the AI could verify. One it could not see is absent rather than zero. */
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

/** The contract's scale for a whole card: a thousand tenths times ten thousand. */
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

/** The criteria of a project's rubric that the AI could not verify. */
export function unverifiedIn(
  review: AiReview,
  criteria: readonly { id: string; weightBps: number }[],
): { id: string; weightBps: number }[] {
  if (review.status !== "reviewed") {
    return [];
  }

  return criteria.filter((one) => !review.criteria.some((scored) => scored.criterion === one.id));
}

/**
 * The teams that passed the first stage.
 *
 * The top `size` of the quick ranking, and beside them any project that fell
 * below the line only because part of it could not be seen. Its total counts
 * that part as nothing, so cutting it there would be a verdict on code nobody
 * read. It passes when what was seen scores as well as the last project in,
 * and the deep read settles the rest. It takes nobody's place.
 */
export function shortlistOf(
  reviews: readonly AiReview[],
  size: number | null,
  criteriaOf: (team: number) => readonly { id: string; weightBps: number }[] = () => [],
): Set<number> {
  if (size === null) {
    return new Set();
  }

  const scored = ranked(reviews).filter((review) => review.totalScore !== null);
  const line = scored[size - 1]?.totalScore ?? 0;

  return new Set(
    scored
      .filter((review, at) => {
        if (at < size) {
          return true;
        }

        const criteria = criteriaOf(review.team);
        const weight = (list: readonly { weightBps: number }[]) => list.reduce((sum, one) => sum + one.weightBps, 0);
        const all = weight(criteria);
        const unseen = weight(unverifiedIn(review, criteria));

        return unseen > 0 && unseen < all && (review.totalScore! * all) / (all - unseen) >= line;
      })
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
