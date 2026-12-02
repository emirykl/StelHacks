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

function reportOf(criteria: unknown[]): unknown {
  return {
    report: {
      advisory_score: 70,
      recommendation: "ReadyForReview",
      criteria,
      missing_information: [],
    },
  };
}

function criterion(id: string, score: number): unknown {
  return { id, verdict: "met", score, confidence: "high", supporting_links: [], rationale: "" };
}

function answerWith(body: unknown): void {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));
}

async function totalFor(body: unknown): Promise<number> {
  answerWith(body);
  const batch = await submit([{ id: "7", stage: "quick", project, hackathon: { name: "StelHacks", tagline: null, description: null }, criteria: rubric }]);
  const outcome = (await outcomes(batch, () => rubric)).get("7");

  if (!outcome || outcome.status !== "reviewed") throw new Error(`expected a review, got ${outcome?.status}`);

  return outcome.totalScore;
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
