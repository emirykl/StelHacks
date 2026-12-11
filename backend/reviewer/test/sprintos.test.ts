import { beforeAll, describe, expect, it, vi } from "vitest";

import type { Criterion } from "../src/chain.js";
import type { Project } from "../src/prompt.js";

/*
  config.ts throws on import when SPRINTOS_API_KEY is unset, so the
  environment has to exist before the module graph is pulled in.
*/
for (const [name, value] of Object.entries({
  SUPABASE_URL: "https://supabase.test",
  SUPABASE_SERVICE_ROLE_KEY: "service-role",
  STELLAR_RPC_URL: "https://rpc.test",
  STELLAR_NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
  GITHUB_TOKEN: "gh-token",
  SPRINTOS_API_KEY: "sk_test",
  SPRINTOS_API_URL: "https://sprintos.test",
})) {
  process.env[name] ??= value;
}

let submit: typeof import("../src/sprintos.js").submit;
let outcomes: typeof import("../src/sprintos.js").outcomes;

beforeAll(async () => {
  ({ submit, outcomes } = await import("../src/sprintos.js"));
});

const rubric: Criterion[] = [
  { id: "technical", weightBps: 6_000 },
  { id: "stellar_use", weightBps: 4_000 },
];

const project: Project = {
  teamId: 7,
  track: "payments",
  title: "Lumen Split",
  summary: null,
  description: null,
  technicalOverview: "A Soroban contract that splits payments.",
  repositoryUrl: "https://github.com/example/lumen-split",
  liveUrl: null,
  demoVideoUrl: null,
  contractAddress: null,
};

function reportOf(criteria: unknown[], extra: Record<string, unknown> = {}): unknown {
  return {
    report: {
      advisory_score: 70,
      recommendation: "ReadyForReview",
      criteria,
      missing_information: [],
      ...extra,
    },
  };
}

function criterion(id: string, score: number): unknown {
  return { id, verdict: "met", score, confidence: "high", supporting_links: [], rationale: "" };
}

function answerWith(body: unknown): void {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));
}

async function reviewFor(body: unknown, criteria: Criterion[] = rubric, stage: "quick" | "deep" = "quick") {
  answerWith(body);
  const batch = await submit([{ id: "7", stage, project, hackathon: { name: "StelHacks", tagline: null, description: null }, criteria }]);
  const outcome = (await outcomes(batch, () => criteria)).get("7");

  if (!outcome || outcome.status !== "reviewed") throw new Error(`expected a review, got ${outcome?.status}`);

  return outcome;
}

async function totalFor(body: unknown): Promise<number> {
  return (await reviewFor(body)).totalScore;
}

/** The request body SprintOS was actually sent. */
function sentBody(): { criteria: Array<{ id: string; text: string }>; kind: string } {
  const sent = vi.mocked(fetch).mock.calls[0]?.[1] as { body: string } | undefined;

  if (!sent) throw new Error("SprintOS was never called");

  return JSON.parse(sent.body) as { criteria: Array<{ id: string; text: string }>; kind: string };
}

describe("the weighted total the SprintOS backend records", () => {
  /*
    SprintOS returns the criteria it could judge, in its own order, and may
    return fewer than were asked for. Zipping its array against the rubric by
    position would hand one criterion another's weight — which changes who
    wins a hackathon. The total must be matched by criterion id, the same way
    the Anthropic-backed path does it through answer.ts.
  */
  it("is the same whichever order SprintOS returns the criteria in", async () => {
    const asAsked = await totalFor(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));
    const reordered = await totalFor(reportOf([criterion("stellar_use", 40), criterion("technical", 80)]));

    expect(asAsked).toBe(640_000);
    expect(reordered).toBe(640_000);
  });

  it("scores a criterion SprintOS did not return as zero instead of shifting the rest up", async () => {
    /* 40 * 4_000 only: `technical` is absent, and must not inherit
       stellar_use's score by sitting first in the rubric. */
    expect(await totalFor(reportOf([criterion("stellar_use", 40)]))).toBe(160_000);
  });

  it("ignores a criterion SprintOS returned that the rubric never asked for", async () => {
    const total = await totalFor(
      reportOf([criterion("technical", 80), criterion("stellar_use", 40), criterion("invented", 100)]),
    );

    expect(total).toBe(640_000);
  });
});

describe("what a judge is shown about the source", () => {
  const finding = (severity: string, detail: string, path = "package.json") => ({
    kind: "install_hook",
    severity,
    path,
    detail,
  });

  it("puts security notes where the judging panel already looks, worst first", async () => {
    const outcome = await reviewFor(
      reportOf([criterion("technical", 80), criterion("stellar_use", 40)], {
        security: {
          source_reviewed: true,
          read_fully: true,
          findings: [finding("low", "A dev dependency is unpinned."), finding("high", "A postinstall script downloads a binary.")],
        },
      }),
      rubric,
      "deep",
    );

    if (outcome.status !== "reviewed") throw new Error("expected a review");

    /* weaknesses is the column the panel renders, so the notes need no
       migration and no new screen to be seen. */
    expect(outcome.review.weaknesses[0]).toContain("high");
    expect(outcome.review.weaknesses[0]).toContain("postinstall");
    expect(outcome.review.weaknesses[1]).toContain("low");
    expect(outcome.review.report).toContain("2 security note(s), 1 high");
  });

  it("does not let a security note move a score", async () => {
    const clean = await totalFor(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));
    const flagged = await totalFor(
      reportOf([criterion("technical", 80), criterion("stellar_use", 40)], {
        security: { source_reviewed: true, read_fully: true, findings: [finding("high", "A postinstall script downloads a binary.")] },
      }),
    );

    /* The rubric is the judges'. A note SprintOS wrote is not a criterion
       they chose, and must not quietly become one. */
    expect(flagged).toBe(clean);
  });

  it("says plainly when the read was cut short, rather than implying a whole repository was checked", async () => {
    const outcome = await reviewFor(
      reportOf([criterion("technical", 80)], {
        security: { source_reviewed: true, read_fully: false, findings: [finding("medium", "An install hook runs a shell script.")] },
      }),
      rubric,
      "deep",
    );

    if (outcome.status !== "reviewed") throw new Error("expected a review");
    expect(outcome.review.weaknesses.some((line) => line.includes("only part of it"))).toBe(true);
  });

  it("adds nothing at all when no source was read", async () => {
    const outcome = await reviewFor(reportOf([criterion("technical", 80)]));

    if (outcome.status !== "reviewed") throw new Error("expected a review");

    /* A quick review opened no code. An empty security list here would read
       as "checked and clean", which it never was. */
    expect(outcome.review.weaknesses).toEqual([]);
    expect(outcome.review.report).toBe("ReadyForReview");
  });
});

describe("the rubric SprintOS is asked to read", () => {
  it("sends a criterion too short for the API under a name long enough to accept", async () => {
    await reviewFor(reportOf([criterion("ux", 80)]), [{ id: "ux", weightBps: 10_000 }]);

    /* The constitution stores `ux` and a weight, nothing else. SprintOS
       requires four characters, and a rejected request fails the whole
       project rather than one criterion. */
    const sent = sentBody();
    expect(sent.criteria[0]?.id).toBe("ux");
    expect(sent.criteria[0]?.text.length).toBeGreaterThanOrEqual(4);
  });

  it("asks for a deep review when the run is a deep one", async () => {
    await reviewFor(reportOf([criterion("technical", 80)]), rubric, "deep");
    expect(sentBody().kind).toBe("deep");
  });
});

describe("what a judge watching the run is told", () => {
  /*
    A slice is twenty five projects. Reporting only when a slice finishes
    means a run of twenty shows nothing at all until it is over, and a judge
    cannot tell a slow run from a stuck one. SprintOS reviews one project per
    call, so it knows after every one.
  */
  it("reports progress after every project, not once per batch", async () => {
    answerWith(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));

    const seen: number[] = [];
    const requests = [1, 2, 3, 4, 5, 6, 7].map((team) => ({
      id: String(team),
      stage: "quick" as const,
      project: { ...project, teamId: team },
      hackathon: { name: "StelHacks", tagline: null, description: null },
      criteria: rubric,
    }));

    await submit(requests, (completed) => {
      seen.push(completed);
    });

    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("never reports the same count twice or counts backwards", async () => {
    answerWith(reportOf([criterion("technical", 80)]));

    const seen: number[] = [];
    const requests = [1, 2, 3, 4, 5, 6].map((team) => ({
      id: String(team),
      stage: "quick" as const,
      project: { ...project, teamId: team },
      hackathon: { name: "StelHacks", tagline: null, description: null },
      criteria: rubric,
    }));

    await submit(requests, (completed) => {
      seen.push(completed);
    });

    /* Six requests run five at a time, so the increments are shared across
       workers; the count still has to climb by one each time. */
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("finishes the reviews even when recording the progress throws", async () => {
    answerWith(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));

    const batch = await submit(
      [{ id: "7", stage: "quick", project, hackathon: { name: "StelHacks", tagline: null, description: null }, criteria: rubric }],
      () => {
        throw new Error("the database said no");
      },
    );

    const outcome = (await outcomes(batch, () => rubric)).get("7");

    /* A progress row is a display. Losing it must not throw away a review
       that has already been paid for. */
    expect(outcome?.status).toBe("reviewed");
  });
});
