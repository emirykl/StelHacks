/**
 * What the judges of one hackathon gave its projects.
 *
 * Shared between them and shown to nobody else. None of it reaches the chain:
 * the judges choose the winners, and these are what they talk about while doing
 * it. Types and arithmetic only, so the route and the browser can both import it.
 */

/** Tenths of a point on each criterion's own nought to a hundred. */
export type Scores = Record<string, number>;

export interface JudgeScore {
  team: number;
  judge: string;
  scores: Scores;
  note: string;
  at: string;
}

export interface JudgeSeat {
  address: string;
  name: string | null;
  tracks: string[];
}

export type JudgeRoom =
  | { access: "signed-out" }
  | { access: "denied" }
  | { access: "granted"; mine: string[]; judges: JudgeSeat[]; scores: JudgeScore[] };

export const NOTE_LIMIT = 2_000;

type Criteria = readonly { id: string; weightBps: number }[];

/** What one criterion is worth on a hundred point card. */
export function worthOf(criterion: { weightBps: number }): number {
  return criterion.weightBps / 100;
}

/** Points out of the criterion's weight, which is how a rubric is read. */
export function pointsOf(score: number, criterion: { weightBps: number }): number {
  return (score / 1_000) * worthOf(criterion);
}

/** The same the other way, for what a judge typed. */
export function scoreFrom(points: number, criterion: { weightBps: number }): number {
  const worth = worthOf(criterion);

  return worth <= 0 ? 0 : Math.max(0, Math.min(1_000, Math.round((points / worth) * 1_000)));
}

/** A whole card out of a hundred. */
export function totalOf(scores: Scores, criteria: Criteria): number {
  return criteria.reduce((sum, criterion) => sum + pointsOf(scores[criterion.id] ?? 0, criterion), 0);
}

/** The mean of the judges who scored a project, or null when none has. */
export function averageOf(given: readonly JudgeScore[], criteria: Criteria): number | null {
  if (given.length === 0) {
    return null;
  }

  return given.reduce((sum, one) => sum + totalOf(one.scores, criteria), 0) / given.length;
}

/**
 * Posted scores, if they are exactly this rubric's.
 *
 * Every criterion and no other, each inside its range. A card missing one would
 * be averaged as if the judge had given it nothing.
 */
export function asScores(value: unknown, criteria: Criteria): Scores | null {
  if (typeof value !== "object" || value === null || Array.isArray(value) || criteria.length === 0) {
    return null;
  }

  const given = value as Record<string, unknown>;
  const fits =
    Object.keys(given).length === criteria.length &&
    criteria.every(({ id }) => {
      const score = given[id];

      return typeof score === "number" && Number.isInteger(score) && score >= 0 && score <= 1_000;
    });

  return fits ? (given as Scores) : null;
}

/** A number as a rubric writes it: no trailing zero where it says nothing. */
export function figure(value: number): string {
  return String(Math.round(value * 10) / 10);
}
