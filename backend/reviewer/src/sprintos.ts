import { createHash, randomUUID } from "node:crypto";

import type { Criterion } from "./chain.js";
import { settings } from "./config.js";
import type { Outcome } from "./db.js";
import { repositoryOf } from "./github.js";
import { titleOf, type Hackathon, type Project, type Stage } from "./prompt.js";
import { validate, weightedTotal, type Confidence } from "./schema.js";

/**
 * SprintOS's public Review API as this service's model backend.
 *
 * Same shape `review.ts` already calls it with — `submit`, `ended`,
 * `outcomes` — so the whole integration is the import at the top of
 * `review.ts`. The queue, the chunking and the database are untouched.
 *
 * Two differences from a batch provider are worth naming. SprintOS answers one
 * project per call rather than one batch job, so `submit` runs several at once
 * and reports progress as each finishes; `ended` is a no-op, because by the
 * time `submit` resolves every result is already in `pending`.
 *
 * What does not differ is what is allowed into the database. A review from
 * here goes through `schema.ts`'s `validate` exactly as the model-backed path
 * did: every rubric criterion scored, every score inside the scale, and
 * nothing above half the scale without evidence quoted for it. A backend that
 * could skip those checks would be a second, looser way into the ranking.
 */

export interface Request {
  id: string;
  stage: Stage;
  project: Project;
  hackathon: Hackathon;
  criteria: readonly Criterion[];
  /** The commit that stood when submissions closed, or null when it could not be resolved. */
  commitSha: string | null;
}

interface SprintOSCriterion {
  id: string;
  verdict: "met" | "partially_met" | "not_met" | "cannot_verify";
  score?: number;
  confidence: Confidence;
  supporting_links: string[];
  rationale: string;
}

interface SprintOSFinding {
  kind: string;
  severity: "high" | "medium" | "low";
  /** The file it was read in. SprintOS drops a finding that names none. */
  path?: string;
  detail: string;
}

/**
 * Present only on a deep review whose repository SprintOS could actually
 * read. Absent, rather than empty, when no code was opened — so a review that
 * read nothing is never mistaken for one that read the source and found
 * nothing wrong with it.
 */
interface SprintOSSecurity {
  source_reviewed: true;
  /** False when a size budget cut the read short; the findings cover only what was read. */
  read_fully: boolean;
  findings: SprintOSFinding[];
}

interface SprintOSReport {
  advisory_score: number;
  recommendation: "ReadyForReview" | "RevisionSuggested";
  criteria: SprintOSCriterion[];
  missing_information: string[];
  /** Which model SprintOS used, so this service can record what produced the review. */
  model?: string;
  security?: SprintOSSecurity;
}

/**
 * What the run and its rows record as having produced the reviews.
 *
 * The concrete model is added per review when SprintOS names it. A run is
 * marked with the backend alone, because it is started before any answer has
 * said which model SprintOS chose.
 */
export const BACKEND = "sprintos";

const pending = new Map<string, Map<string, Outcome>>();

/**
 * How many reviews are in flight at once.
 *
 * Five, because that is what SprintOS allows one key: their job lock bounds a
 * caller to five concurrent reviews and answers a sixth with a 409. Asking for
 * more would not go faster, it would mark projects failed.
 */
const CONCURRENCY = 5;

/** Tries per project, counting the first. Only a refusal worth waiting out is retried. */
const ATTEMPTS = 3;

/**
 * Whether this deployment can run an AI review at all.
 *
 * The key is optional, so the service starts and judges keep scoring by hand
 * either way. What must not happen is a run that looks like it is working and
 * quietly turns every project into a 401.
 */
export function available(): boolean {
  return settings.sprintosApiKey.trim().length > 0;
}

/**
 * The longest each free text field may be, as SprintOS's API enforces it.
 *
 * Measured against the live API rather than taken on trust: anything longer is
 * refused with a 400 for the whole project. A hackathon description can run to
 * twenty thousand characters, so sending it unclipped would fail every project
 * of an event that set no tagline.
 */
export const LIMITS = { title: 200, outcome: 500, note: 2000 } as const;

/** Cut to a length, marking the cut so a reader knows the text went on. */
function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Every link the team gave, each one a piece of evidence.
 *
 * A live site and a demo video show different things, the product running and
 * the team walking through it, so both are sent rather than one in place of
 * the other.
 */
function evidenceLinks({ project, commitSha }: Request): Array<{ url: string; type: "repo" | "demo" }> {
  const links: Array<{ url: string; type: "repo" | "demo" }> = [];
  const repository = repositoryAt(project.repositoryUrl, commitSha);
  if (repository) links.push({ url: repository, type: "repo" });
  if (project.liveUrl && project.liveUrl !== project.repositoryUrl) links.push({ url: project.liveUrl, type: "demo" });
  if (project.demoVideoUrl) links.push({ url: project.demoVideoUrl, type: "demo" });
  return links;
}

/**
 * The repository as it stood when submissions closed.
 *
 * A bare address means whatever the default branch holds by the time a judge
 * presses the button, so a team that kept working after the close would be
 * reviewed on code it never submitted while the row named the older commit.
 * With no commit to name, the repository is left out rather than read as it is
 * today. A host other than GitHub has no commit to look up, so its address goes
 * as the team gave it.
 */
function repositoryAt(url: string | null, commitSha: string | null): string | null {
  const repo = repositoryOf(url);

  if (repo === null) return url;

  return commitSha === null ? null : `https://github.com/${repo.owner}/${repo.name}/tree/${commitSha}`;
}

const NOT_AS_SUBMITTED =
  "The repository was not read: the commit that stood when submissions closed could not be resolved.";

/**
 * Everything the team wrote about their project, in the one field SprintOS
 * reads prose from.
 *
 * It used to be the technical overview or, failing that, the description, so a
 * team that filled in both lost the description, and every team lost its
 * title, summary and deployed contract. Now each goes in, labelled, in the
 * order a reviewer needs them: what the project is and where it is deployed
 * first, because those are short and decisive; then the technical overview,
 * which is the substance the rubric is read against; then the description
 * with whatever room is left. The note is capped by the API, so the last part
 * that does not fit is cut rather than the request refused.
 */
export function noteFor(project: Project): string | undefined {
  const parts = [
    project.title === null ? null : `Project: ${project.title}`,
    project.summary === null ? null : `Summary: ${project.summary}`,
    project.contractAddress === null ? null : `Deployed contract: ${project.contractAddress}`,
    project.technicalOverview === null ? null : `Technical overview:\n${project.technicalOverview}`,
    project.description === null ? null : `Description:\n${project.description}`,
  ].filter((part): part is string => part !== null);

  let note = "";

  for (const part of parts) {
    const joined = note.length === 0 ? part : `${note}\n\n${part}`;

    if (joined.length <= LIMITS.note) {
      note = joined;
      continue;
    }

    /* Room for the label and a few words is worth taking; less than that is a
       fragment that tells a reviewer nothing. */
    const room = LIMITS.note - (note.length === 0 ? 0 : note.length + 2);

    if (room >= 40) note = note.length === 0 ? clip(part, room) : `${note}\n\n${clip(part, room)}`;

    break;
  }

  return note.length === 0 ? undefined : note;
}

/**
 * The rubric line as SprintOS is asked to read it.
 *
 * The constitution stores a criterion as a `Symbol` and a weight, and nothing
 * else — there is no prose anywhere to send. `titleOf` is the whole of what a
 * judge named it, and SprintOS requires at least four characters, which a
 * two-letter symbol like `ux` does not reach. Naming it a rubric criterion is
 * both true and long enough.
 */
function criterionText(id: string, described: string | undefined): string {
  const title = titleOf(id);
  const named = title.length >= 4 ? title : `${title} (rubric criterion)`;

  /* The organizer's own words when there are any. A name alone reads
     differently to every reader, and the AI is the one reader that cannot ask
     what "Impact" was meant to cover at this event. */
  const words = described?.trim() ?? "";

  return words.length > 0 ? `${named}: ${words}` : named;
}

/**
 * Security notes written where a judge already looks.
 *
 * `ai_reviews.weaknesses` is the column the judging panel reads, so the notes
 * arrive without a migration or a new screen. Highest severity first, because
 * the first line is the one that gets read.
 *
 * These are not scores and must not become scores: the rubric is the judges',
 * and nothing here touches a criterion's score or the weighted total.
 */
function securityLines(security: SprintOSSecurity | undefined): string[] {
  if (!security) return [];

  const order = { high: 0, medium: 1, low: 2 } as const;
  const sorted = [...security.findings].sort((a, b) => order[a.severity] - order[b.severity]);
  const lines = sorted.map(
    (finding) =>
      `Security (${finding.severity}, ${finding.kind})${finding.path ? ` in ${finding.path}` : ""}: ${finding.detail}`,
  );

  if (lines.length > 0 && !security.read_fully) {
    lines.push("Security: the repository was larger than the read budget, so these notes cover only part of it.");
  }

  return lines;
}

/**
 * ReadyForReview/RevisionSuggested is a narrower call than
 * PASS/MANUAL_REVIEW/LOW_PRIORITY — SprintOS's guarantee is "never a
 * decision", so it does not try to approximate a three-way call itself.
 * This mapping is StelHacks' judgement to make, not SprintOS's; it is a
 * starting point to tune, not a claim that these thresholds are right.
 */
function recommendationFor(report: SprintOSReport): "PASS" | "MANUAL_REVIEW" | "LOW_PRIORITY" {
  /* The overall number counts what SprintOS could not see as nothing, so a low
     one says little here. Somebody has to look. */
  if (report.criteria.some(unverified)) return "MANUAL_REVIEW";
  if (report.recommendation === "ReadyForReview" && report.advisory_score >= 70) return "PASS";
  if (report.advisory_score < 30) return "LOW_PRIORITY";
  return "MANUAL_REVIEW";
}

/** SprintOS could not see enough to judge this one. The number beside it is a placeholder. */
function unverified(criterion: SprintOSCriterion): boolean {
  return criterion.verdict === "cannot_verify";
}

const CONFIDENCE_RANK: Record<Confidence, number> = { low: 0, medium: 1, high: 2 };

/** The lowest confidence SprintOS reported across criteria — a single ambiguous criterion should not be hidden behind a confident-looking whole. */
function overallConfidence(criteria: readonly SprintOSCriterion[]): Confidence {
  if (criteria.length === 0) return "medium";
  return criteria.reduce<Confidence>(
    (worst, c) => (CONFIDENCE_RANK[c.confidence] < CONFIDENCE_RANK[worst] ? c.confidence : worst),
    "high",
  );
}

/**
 * SprintOS's report in the shape `validate` reads.
 *
 * A translation and nothing more: no score is invented here, and a criterion
 * SprintOS did not return is simply absent, which `validate` refuses by name
 * rather than scoring as zero. Counting an unanswered criterion as zero would
 * turn a review that failed into one that ranks.
 *
 * One SprintOS answered with "cannot verify" goes on without a score, and is
 * named among the missing information with the reason. Its placeholder number
 * must not be stored: the collection service builds the cards that stand in for
 * an absent judge from these rows, and a zero there would be counted as a verdict.
 */
function asAnswer(report: SprintOSReport, unread: readonly string[]): Record<string, unknown> {
  const unseen = report.criteria.filter(unverified);
  const missing = [
    ...unread,
    ...unseen.map((one) => `${titleOf(one.id)} could not be verified, so it has no score. ${one.rationale}`.trim()),
    /* SprintOS lists the same criteria under their ids. Said once is enough. */
    ...report.missing_information.filter((line) => !unseen.some((one) => line.startsWith(`${one.id}: `))),
  ];
  const criteria: Record<string, unknown> = {};

  for (const criterion of report.criteria) {
    criteria[criterion.id] = {
      /* SprintOS scores out of a hundred; the contract keeps tenths. Scaled
         here, at the boundary, so everything after it reads one scale. */
      score: unverified(criterion)
        ? null
        : typeof criterion.score === "number"
          ? Math.round(criterion.score * 10)
          : criterion.score,
      reason: criterion.rationale,
      evidence: criterion.supporting_links,
      concerns: [],
    };
  }

  const security = securityLines(report.security);
  const high = report.security?.findings.filter((finding) => finding.severity === "high").length ?? 0;
  const headline = [
    report.recommendation,
    security.length > 0
      ? `${report.security?.findings.length} security note(s)${high > 0 ? `, ${high} high` : ""}`
      : null,
    missing.length > 0 ? `Missing: ${missing.join("; ")}` : null,
  ]
    .filter((part) => part !== null)
    .join(". ");

  return {
    report: headline,
    confidence: overallConfidence(report.criteria),
    recommendation: recommendationFor(report),
    strengths: [],
    /* Security notes first: a judge about to clone this repository wants them
       before anything else. They change no score. */
    weaknesses: [...security, ...missing],
    missingInformation: missing,
    criteria,
  };
}

/** What the hackathon is for, in the space SprintOS gives it: the tagline when there is one, else the description cut down. */
function outcomeOf(hackathon: Hackathon): string | undefined {
  const text = hackathon.tagline ?? hackathon.description;

  return text === null ? undefined : clip(text, LIMITS.outcome);
}

/** Refusals worth waiting out rather than failing the project over. */
function worthRetrying(status: number): boolean {
  return status === 429 || status === 409 || status >= 500;
}

function waitFor(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * One project, start to finish, and never anything else.
 *
 * Everything that can throw is caught here, including reading the body and
 * mapping the report. `submit` runs several of these at once, so an exception
 * escaping this function would reject the whole group and mark every project
 * in the slice failed because one answer was malformed.
 */
async function reviewOne(request: Request): Promise<Outcome> {
  const links = evidenceLinks(request);
  const unread = request.project.repositoryUrl && !links.some((link) => link.type === "repo") ? [NOT_AS_SUBMITTED] : [];

  if (links.length === 0) {
    return { status: "failed", why: unread[0] ?? "no repository or demo link to review" };
  }

  const body = {
    title: clip(`${request.hackathon.name} — ${request.project.track}`, LIMITS.title),
    outcome: outcomeOf(request.hackathon),
    criteria: request.criteria.map((c) => ({
      id: c.id,
      text: criterionText(c.id, request.hackathon.criteria[request.project.track]?.[c.id]),
    })),
    evidence_links: links,
    note: noteFor(request.project),
    kind: request.stage === "deep" ? "deep" : "standard",
  };

  const sent = JSON.stringify(body);
  /* Over exactly what was sent, so "the reviewer saw something else" is a
     claim that can be checked rather than an accusation nobody can answer. */
  const inputHash = createHash("sha256").update(sent).digest();

  let why = "SprintOS did not answer";

  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    let res: Response;

    try {
      res = await fetch(`${settings.sprintosBaseUrl}/api/v1/review`, {
        method: "POST",
        headers: { authorization: `Bearer ${settings.sprintosApiKey}`, "content-type": "application/json" },
        body: sent,
      });
    } catch (thrown) {
      why = `SprintOS was not reachable (${thrown instanceof Error ? thrown.message : String(thrown)})`;
      if (attempt < ATTEMPTS) await waitFor(backoffFor(attempt, null));
      continue;
    }

    if (!res.ok) {
      const problem = (await res.json().catch(() => null)) as { error?: string } | null;
      why = problem?.error ?? `SprintOS returned HTTP ${res.status}`;

      if (worthRetrying(res.status) && attempt < ATTEMPTS) {
        await waitFor(backoffFor(attempt, res.headers.get("retry-after")));
        continue;
      }

      return { status: "failed", why };
    }

    let report: SprintOSReport;

    try {
      /* A 200 is not a promise of the body being what it should be: a changed
         format, a truncated answer or a proxy's own error page all arrive
         this way. */
      const answered = (await res.json()) as { report?: SprintOSReport };

      if (!answered || typeof answered.report !== "object" || answered.report === null) {
        return { status: "failed", why: "SprintOS answered without a report" };
      }

      report = answered.report;

      if (!Array.isArray(report.criteria)) {
        return { status: "failed", why: "SprintOS's report carried no criteria" };
      }

      /* Keyed by id further down, so a second entry for one criterion would
         silently replace the first. Which of two scores was meant is not a
         question this service can answer, so the report is refused. */
      const ids = report.criteria.map((criterion) => criterion.id);
      const repeated = ids.filter((id, at) => ids.indexOf(id) !== at);

      if (repeated.length > 0) {
        return { status: "failed", why: `SprintOS scored ${[...new Set(repeated)].join(", ")} more than once` };
      }
    } catch (thrown) {
      return {
        status: "failed",
        why: `SprintOS's answer could not be read (${thrown instanceof Error ? thrown.message : String(thrown)})`,
      };
    }

    /* With nothing verified there is no review, only a total of zero that
       would place the project last. It is read by hand instead. */
    if (report.criteria.length > 0 && report.criteria.every(unverified)) {
      const notes = [...unread, ...(report.missing_information ?? []).slice(0, 3)];

      return { status: "failed", why: ["SprintOS could not verify any criterion.", ...notes].join(" ") };
    }

    /* The same gate the model-backed path went through. A backend that could
       skip it would be a looser second way into the ranking. */
    const checked = validate(asAnswer(report, unread), request.criteria);

    if (!checked.ok) {
      return { status: "failed", why: `SprintOS's report was refused: ${checked.why}` };
    }

    return {
      status: "reviewed",
      review: checked.review,
      /* Matched by criterion id, never by position: SprintOS returns the
         criteria it could judge in its own order, so zipping the two arrays
         by index would hand one criterion another's weight. */
      totalScore: weightedTotal(checked.review.criteria, request.criteria),
      model: report.model ? `${BACKEND}:${report.model}` : BACKEND,
      inputHash,
    };
  }

  return { status: "failed", why };
}

/** Honour the server's own retry-after when it gives one; otherwise back off. */
function backoffFor(attempt: number, retryAfter: string | null): number {
  const asked = Number(retryAfter);

  /* Zero is an answer: a server that says "retry now" is taken at its word
     rather than overruled with a wait it did not ask for. */
  if (Number.isFinite(asked) && asked >= 0) return Math.min(asked, 60) * 1_000;

  return Math.min(2 ** attempt, 30) * 1_000;
}

export async function submit(
  requests: readonly Request[],
  /**
   * Called as each project finishes, with how many are done.
   *
   * A batch provider hands back nothing until the whole batch returns, so a
   * run's progress could only move a slice at a time. This path reviews one
   * project per call and therefore knows after every one — the difference
   * between a judge watching a count climb and one watching a bar that has
   * not moved in ten minutes.
   */
  onProgress?: (completed: number) => void | Promise<void>,
): Promise<string> {
  const batchId = randomUUID();
  const results = new Map<string, Outcome>();

  let cursor = 0;
  let completed = 0;
  /* Five workers finish in any order, and each count is a separate write. Sent
     one after another, the counts land in the order they were reached, so the
     panel's number never steps back because an earlier write arrived late. */
  let reported: Promise<void> = Promise.resolve();

  async function worker(): Promise<void> {
    while (cursor < requests.length) {
      const mine = requests[cursor++];
      if (!mine) continue;

      /* reviewOne is written not to throw; this is the belt to its braces,
         because one escaped exception here fails every project in the slice
         rather than the one it belongs to. */
      let outcome: Outcome;

      try {
        outcome = await reviewOne(mine);
      } catch (thrown) {
        outcome = {
          status: "failed",
          why: `the review could not be completed (${thrown instanceof Error ? thrown.message : String(thrown)})`,
        };
      }

      results.set(mine.id, outcome);
      completed += 1;

      const reached = completed;

      reported = reported.then(async () => {
        try {
          await onProgress?.(reached);
        } catch {
          /* Progress is a display. A database that will not take the count is
             not a reason to abandon reviews already paid for. */
        }
      });
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, requests.length) }, worker));
  await reported;

  pending.set(batchId, results);
  return batchId;
}

/** No-op: `submit` above does not return until every result for the batch is already in hand. */
export async function ended(_batchId: string): Promise<void> {}

export async function outcomes(
  batchId: string,
  _criteriaOf: (id: string) => readonly Criterion[],
): Promise<Map<string, Outcome>> {
  const results = pending.get(batchId);
  pending.delete(batchId);
  return results ?? new Map();
}
