import { randomUUID } from "node:crypto";

import type { Criterion } from "./chain.js";
import { settings } from "./config.js";
import type { Outcome } from "./db.js";
import { titleOf, type Hackathon, type Project, type Stage } from "./prompt.js";
import { weightedTotal, type Confidence } from "./schema.js";

/**
 * SprintOS's public Review API as this service's model backend.
 *
 * Same shape `review.ts` already calls `model.ts` with — `submit`, `ended`,
 * `outcomes` — so the whole integration is swapping the import at the top of
 * `review.ts`. Nothing about the queue, the chunking, or the database
 * changes.
 *
 * Trade-off worth naming: SprintOS's API is one project per call, not a
 * batch, so `submit` here fires up to `CONCURRENCY` requests at once rather
 * than handing Anthropic one combined batch job. `ended` is a no-op — by the
 * time `submit` resolves, every result for that batch id is already in
 * `pending`, which `outcomes` reads and clears.
 */

export interface Request {
  id: string;
  stage: Stage;
  project: Project;
  hackathon: Hackathon;
  criteria: readonly Criterion[];
}

interface SprintOSCriterion {
  id: string;
  verdict: "met" | "partially_met" | "not_met" | "cannot_verify";
  /** Absent only on a report generated before this field existed — never true for a live call. */
  score?: number;
  confidence: Confidence;
  supporting_links: string[];
  rationale: string;
}

interface SprintOSReport {
  advisory_score: number;
  recommendation: "ReadyForReview" | "RevisionSuggested";
  criteria: SprintOSCriterion[];
  missing_information: string[];
}

const pending = new Map<string, Map<string, Outcome>>();

function evidenceLinks(project: Project): Array<{ url: string; type: "repo" | "demo" }> {
  const links: Array<{ url: string; type: "repo" | "demo" }> = [];
  if (project.repositoryUrl) links.push({ url: project.repositoryUrl, type: "repo" });
  if (project.liveUrl) links.push({ url: project.liveUrl, type: "demo" });
  else if (project.demoVideoUrl) links.push({ url: project.demoVideoUrl, type: "demo" });
  return links;
}

/** A verdict alone, for the rare report generated before per-criterion `score` existed. */
function scoreFromVerdict(verdict: SprintOSCriterion["verdict"]): number {
  if (verdict === "met") return 90;
  if (verdict === "partially_met") return 50;
  return 0;
}

/**
 * ReadyForReview/RevisionSuggested is a narrower call than
 * PASS/MANUAL_REVIEW/LOW_PRIORITY — SprintOS's guarantee is "never a
 * decision", so it does not try to approximate a three-way call itself.
 * This mapping is StelHacks' judgement to make, not SprintOS's; it is a
 * starting point to tune, not a claim that these thresholds are right.
 */
function recommendationFor(report: SprintOSReport): "PASS" | "MANUAL_REVIEW" | "LOW_PRIORITY" {
  if (report.recommendation === "ReadyForReview" && report.advisory_score >= 70) return "PASS";
  if (report.advisory_score < 30) return "LOW_PRIORITY";
  return "MANUAL_REVIEW";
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

async function reviewOne(request: Request): Promise<Outcome> {
  const links = evidenceLinks(request.project);
  if (links.length === 0) {
    return { status: "failed", why: "no repository or demo link to review" };
  }

  const body = {
    title: `${request.hackathon.name} — ${request.project.track}`,
    outcome: request.hackathon.tagline ?? request.hackathon.description ?? undefined,
    criteria: request.criteria.map((c) => ({ id: c.id, text: titleOf(c.id) })),
    evidence_links: links,
    note: request.project.technicalOverview ?? request.project.description ?? undefined,
    kind: request.stage === "deep" ? "deep" : "standard",
  };

  let res: Response;
  try {
    res = await fetch(`${settings.sprintosBaseUrl}/api/v1/review`, {
      method: "POST",
      headers: { authorization: `Bearer ${settings.sprintosApiKey}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (thrown) {
    return { status: "failed", why: `SprintOS was not reachable (${thrown instanceof Error ? thrown.message : String(thrown)})` };
  }

  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as { error?: string } | null;
    return { status: "failed", why: problem?.error ?? `SprintOS returned HTTP ${res.status}` };
  }

  const { report } = (await res.json()) as { report: SprintOSReport };

  const criteria = report.criteria.map((c) => ({
    criterion: c.id,
    score: c.score ?? scoreFromVerdict(c.verdict),
    reason: c.rationale,
    evidence: c.supporting_links,
    concerns: c.verdict === "cannot_verify" ? ["SprintOS could not verify this criterion from the submitted evidence."] : [],
  }));

  const review = {
    report:
      report.missing_information.length > 0
        ? `${report.recommendation}. Missing: ${report.missing_information.join("; ")}`
        : report.recommendation,
    confidence: overallConfidence(report.criteria),
    recommendation: recommendationFor(report),
    strengths: [] as string[],
    weaknesses: report.missing_information,
    missingInformation: report.missing_information,
    criteria,
  };

  return {
    status: "reviewed",
    review,
    /* Matched by criterion id, never by position: SprintOS returns the
       criteria it could judge, in its own order, so zipping the two arrays
       by index would hand one criterion another's weight the moment a
       report comes back reordered or short. weightedTotal is the same
       function the Anthropic-backed path uses through answer.ts, so both
       backends produce a total the contract can be compared against. */
    totalScore: weightedTotal(criteria, request.criteria),
  };
}

export async function submit(requests: readonly Request[]): Promise<string> {
  const batchId = randomUUID();
  const results = new Map<string, Outcome>();

  /* Bounded concurrency — the per-key rate limit SprintOS mints for this
     integration caps how fast these can actually go; this just avoids
     firing all of them in the same instant regardless of that ceiling. */
  const CONCURRENCY = 5;
  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < requests.length) {
      const mine = requests[cursor++];
      if (!mine) continue;
      results.set(mine.id, await reviewOne(mine));
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, requests.length) }, worker));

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
