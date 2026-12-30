import { beforeAll, describe, expect, it, vi } from "vitest";

import type { Criterion } from "../src/chain.js";
import type { Project } from "../src/prompt.js";

/*
  config.ts reads the environment on import, so it has to exist before the
  module graph is pulled in.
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

const REPO = "https://github.com/example/lumen-split";
const SHA = "4f1c2d3e4f1c2d3e4f1c2d3e4f1c2d3e4f1c2d3e";
const AS_SUBMITTED = `${REPO}/tree/${SHA}`;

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

/** A criterion SprintOS answered, with something quoted for it. */
function criterion(id: string, score: number, evidence: string[] = [REPO]): unknown {
  return {
    id,
    verdict: score >= 70 ? "met" : "partially_met",
    score,
    confidence: "high",
    supporting_links: evidence,
    rationale: "because the source says so",
  };
}

function answerWith(body: unknown, status = 200): void {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));
}

function requestFor(team: number, stage: "quick" | "deep" = "quick", criteria: Criterion[] = rubric) {
  return {
    id: String(team),
    stage,
    project: { ...project, teamId: team },
    hackathon: {
      name: "StelHacks",
      tagline: null,
      description: null,
      criteria: {} as Record<string, Record<string, string>>,
    },
    criteria,
    commitSha: SHA as string | null,
  };
}

async function reviewFor(body: unknown, criteria: Criterion[] = rubric, stage: "quick" | "deep" = "quick") {
  answerWith(body);
  const batch = await submit([requestFor(7, stage, criteria)]);

  const outcome = (await outcomes(batch, () => criteria)).get("7");

  if (outcome === undefined) throw new Error("no outcome was recorded");

  return outcome;
}

async function totalFor(body: unknown): Promise<number> {
  const outcome = await reviewFor(body);

  if (outcome.status !== "reviewed") throw new Error(`expected a review, got ${outcome.why}`);

  return outcome.totalScore;
}

/** The request body SprintOS was actually sent. */
function sentBody(): { criteria: Array<{ id: string; text: string }>; kind: string } {
  const sent = vi.mocked(fetch).mock.calls[0]?.[1] as { body: string } | undefined;

  if (!sent) throw new Error("SprintOS was never called");

  return JSON.parse(sent.body) as { criteria: Array<{ id: string; text: string }>; kind: string };
}

describe("the weighted total the SprintOS backend records", () => {
  /*
    SprintOS returns the criteria it could judge, in its own order. Zipping
    its array against the rubric by position would hand one criterion
    another's weight — which changes who wins a hackathon.
  */
  it("is the same whichever order SprintOS returns the criteria in", async () => {
    const asAsked = await totalFor(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));
    const reordered = await totalFor(reportOf([criterion("stellar_use", 40), criterion("technical", 80)]));

    expect(asAsked).toBe(6_400_000);
    expect(reordered).toBe(6_400_000);
  });

  it("is kept at the contract's own scale, comparable to a judge's card", async () => {
    expect(await totalFor(reportOf([criterion("technical", 100), criterion("stellar_use", 100)]))).toBe(10_000_000);
  });
});

describe("what is allowed into the ranking", () => {
  /*
    The model-backed path put every answer through schema.ts before storing
    it. A second backend that skipped those checks would be a looser way into
    the same ranking, so these are the same refusals, reached through
    SprintOS.
  */
  it("refuses a report that leaves a rubric criterion unanswered, rather than scoring it zero", async () => {
    const outcome = await reviewFor(reportOf([criterion("stellar_use", 40)]));

    /* Zero is a score, and a score ranks. An unanswered criterion is not a
       judgement about the project at all — recording it as one quietly turns
       a failed review into a placed one. */
    expect(outcome.status).toBe("failed");
    if (outcome.status === "failed") expect(outcome.why).toContain("technical was not scored");
  });

  it("refuses a high score with nothing quoted to support it", async () => {
    const outcome = await reviewFor(
      reportOf([criterion("technical", 80, []), criterion("stellar_use", 40)]),
    );

    expect(outcome.status).toBe("failed");
    if (outcome.status === "failed") expect(outcome.why).toContain("no evidence quoted");
  });

  it("accepts a low score with nothing quoted, which is the honest answer to thin material", async () => {
    expect(await totalFor(reportOf([criterion("technical", 50, []), criterion("stellar_use", 40)]))).toBe(4_600_000);
  });

  it("refuses a score outside the contract's scale", async () => {
    const outcome = await reviewFor(reportOf([criterion("technical", 140), criterion("stellar_use", 40)]));

    expect(outcome.status).toBe("failed");
  });

  it("refuses a report that scores a criterion the rubric never set", async () => {
    const outcome = await reviewFor(
      reportOf([criterion("technical", 80), criterion("stellar_use", 40), criterion("invented", 100)]),
    );

    expect(outcome.status).toBe("failed");
    if (outcome.status === "failed") expect(outcome.why).toContain("invented");
  });

  /** Keyed by id, a second entry would silently overwrite the first, and nobody could say which score was meant. */
  it("refuses a report that scores one criterion twice", async () => {
    const outcome = await reviewFor(
      reportOf([criterion("technical", 20), criterion("stellar_use", 40), criterion("technical", 90)]),
    );

    expect(outcome.status).toBe("failed");
    if (outcome.status === "failed") expect(outcome.why).toContain("technical");
  });
});

describe("what the record says produced the review", () => {
  it("names SprintOS and the model behind it, not this service's own setting", async () => {
    const outcome = await reviewFor(
      reportOf([criterion("technical", 80), criterion("stellar_use", 40)], { model: "gpt-5.6" }),
    );

    if (outcome.status !== "reviewed") throw new Error(outcome.why);

    /* A row naming a model that did not write the review is worse than one
       naming none, because it reads as a fact. */
    expect(outcome.model).toBe("sprintos:gpt-5.6");
  });

  it("hashes exactly the request that was sent, so a changed input is visible", async () => {
    const first = await reviewFor(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));
    const second = await reviewFor(
      reportOf([criterion("technical", 80), criterion("stellar_use", 40)]),
      [{ id: "technical", weightBps: 10_000 }],
    );

    if (first.status !== "reviewed") throw new Error(first.why);

    expect(first.inputHash).toBeInstanceOf(Buffer);
    expect(first.inputHash).toHaveLength(32);

    /* A different rubric is a different request, and must not hash the same. */
    if (second.status === "reviewed") {
      expect(second.inputHash?.toString("hex")).not.toBe(first.inputHash?.toString("hex"));
    }
  });
});

describe("one bad answer", () => {
  it("fails only the project it belongs to, not the whole slice", async () => {
    const good = JSON.stringify(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));

    /* The second project gets a 200 carrying a proxy's HTML error page — the
       shape of failure that used to throw inside Promise.all and mark every
       project in the slice failed. */
    let call = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        call += 1;
        return call === 2
          ? new Response("<html>502 Bad Gateway</html>", { status: 200 })
          : new Response(good, { status: 200 });
      }),
    );

    const batch = await submit([requestFor(1), requestFor(2), requestFor(3)]);
    const results = await outcomes(batch, () => rubric);

    const statuses = [1, 2, 3].map((team) => results.get(String(team))?.status);

    expect(statuses.filter((status) => status === "reviewed")).toHaveLength(2);
    expect(statuses.filter((status) => status === "failed")).toHaveLength(1);
  });

  it("explains itself rather than recording an empty failure", async () => {
    answerWith("not a report at all");
    const batch = await submit([requestFor(7)]);
    const outcome = (await outcomes(batch, () => rubric)).get("7");

    expect(outcome?.status).toBe("failed");
    if (outcome?.status === "failed") expect(outcome.why.length).toBeGreaterThan(0);
  });
});

describe("a refusal worth waiting out", () => {
  it("retries a rate limit instead of failing the project at once", async () => {
    const good = JSON.stringify(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));

    let call = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        call += 1;
        return call === 1
          ? new Response(JSON.stringify({ error: "Too many requests" }), {
              status: 429,
              headers: { "retry-after": "0" },
            })
          : new Response(good, { status: 200 });
      }),
    );

    const batch = await submit([requestFor(7)]);
    const outcome = (await outcomes(batch, () => rubric)).get("7");

    expect(call).toBe(2);
    expect(outcome?.status).toBe("reviewed");
  });

  it("does not retry a refusal that will not change, like a bad key", async () => {
    let call = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        call += 1;
        return new Response(JSON.stringify({ error: "Send a valid Review API key as a Bearer token." }), {
          status: 401,
        });
      }),
    );

    const batch = await submit([requestFor(7)]);
    const outcome = (await outcomes(batch, () => rubric)).get("7");

    expect(call).toBe(1);
    expect(outcome?.status).toBe("failed");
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
          findings: [
            finding("low", "A dev dependency is unpinned."),
            finding("high", "A postinstall script downloads a binary."),
          ],
        },
      }),
      rubric,
      "deep",
    );

    if (outcome.status !== "reviewed") throw new Error(outcome.why);

    expect(outcome.review.weaknesses[0]).toContain("high");
    expect(outcome.review.weaknesses[0]).toContain("postinstall");
    expect(outcome.review.weaknesses[1]).toContain("low");
    expect(outcome.review.report).toContain("2 security note(s), 1 high");
  });

  it("does not let a security note move a score", async () => {
    const clean = await totalFor(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));
    const flagged = await totalFor(
      reportOf([criterion("technical", 80), criterion("stellar_use", 40)], {
        security: {
          source_reviewed: true,
          read_fully: true,
          findings: [finding("high", "A postinstall script downloads a binary.")],
        },
      }),
    );

    /* The rubric is the judges'. A note SprintOS wrote is not a criterion
       they chose, and must not quietly become one. */
    expect(flagged).toBe(clean);
  });

  it("says plainly when the read was cut short, rather than implying a whole repository was checked", async () => {
    const outcome = await reviewFor(
      reportOf([criterion("technical", 80), criterion("stellar_use", 40)], {
        security: {
          source_reviewed: true,
          read_fully: false,
          findings: [finding("medium", "An install hook runs a shell script.")],
        },
      }),
      rubric,
      "deep",
    );

    if (outcome.status !== "reviewed") throw new Error(outcome.why);
    expect(outcome.review.weaknesses.some((line) => line.includes("only part of it"))).toBe(true);
  });

  it("adds nothing at all when no source was read", async () => {
    const outcome = await reviewFor(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));

    if (outcome.status !== "reviewed") throw new Error(outcome.why);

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

  /* The name alone is all the constitution holds, and "Impact" means reach at
     one event and revenue at another. Without the organizer's words the AI is
     the one reader that cannot ask. */
  it("sends what the organizer wrote about a criterion beside its name", async () => {
    answerWith(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));
    const request = requestFor(7);
    request.hackathon.criteria = { payments: { technical: "A contract that runs on testnet" } };
    await outcomes(await submit([request]), () => rubric);

    const sent = sentBody();

    expect(sent.criteria[0]?.text).toBe("Technical: A contract that runs on testnet");
    expect(sent.criteria[1]?.text).toBe("Stellar use");
  });

  /* The contract keeps tenths. A 23.5 rounded to 23 here would be the
     interface deciding a fraction the reviewer gave. */
  it("carries SprintOS's half points into the contract's tenths", async () => {
    const total = await totalFor(
      reportOf([criterion("technical", 23.5), criterion("stellar_use", 10)]),
    );

    expect(total).toBe(235 * 6_000 + 100 * 4_000);
  });

  it("asks for a deep review when the run is a deep one", async () => {
    await reviewFor(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]), rubric, "deep");

    expect(sentBody().kind).toBe("deep");
  });
});

describe("what a judge watching the run is told", () => {
  it("reports progress after every project, not once per batch", async () => {
    answerWith(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));

    const seen: number[] = [];

    await submit([1, 2, 3, 4, 5, 6, 7].map((team) => requestFor(team)), (completed) => {
      seen.push(completed);
    });

    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  /** Each count is its own database write; one that lands late would move the panel's number backwards. */
  it("records the counts in the order they were reached, even when a write is slow", async () => {
    answerWith(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));

    const recorded: number[] = [];

    await submit([1, 2, 3, 4, 5].map((team) => requestFor(team)), async (completed) => {
      /* The first write is the slowest, so without ordering it would land last. */
      await new Promise((resolve) => setTimeout(resolve, completed === 1 ? 30 : 0));
      recorded.push(completed);
    });

    expect(recorded).toEqual([1, 2, 3, 4, 5]);
  });

  it("finishes the reviews even when recording the progress throws", async () => {
    answerWith(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));

    const batch = await submit([requestFor(7)], () => {
      throw new Error("the database said no");
    });

    /* A progress row is a display. Losing it must not throw away a review
       that has already been paid for. */
    expect((await outcomes(batch, () => rubric)).get("7")?.status).toBe("reviewed");
  });
});

/** Everything SprintOS was sent, for the tests that care about more than the rubric. */
function sentRequest(): { title: string; outcome?: string; note?: string; evidence_links: Array<{ url: string; type: string }> } {
  const sent = vi.mocked(fetch).mock.calls[0]?.[1] as { body: string } | undefined;

  if (!sent) throw new Error("SprintOS was never called");

  return JSON.parse(sent.body) as ReturnType<typeof sentRequest>;
}

async function sendFor(over: Partial<Project>, hackathon = { name: "StelHacks", tagline: null as string | null, description: null as string | null, criteria: {} as Record<string, Record<string, string>> }) {
  answerWith(reportOf([criterion("technical", 80), criterion("stellar_use", 40)]));
  await submit([{ ...requestFor(7), project: { ...project, ...over }, hackathon }]);

  return sentRequest();
}

describe("what the team wrote reaches the reviewer", () => {
  /*
    The note used to be the technical overview or, only without one, the
    description. A team that wrote both lost its description, and every team
    lost its title, summary and deployed contract.
  */
  it("sends the title, summary, contract, technical overview and description together", async () => {
    const sent = await sendFor({
      title: "Lumen Split",
      summary: "Split a payment between many receivers.",
      contractAddress: "CABC",
      technicalOverview: "A Soroban contract that splits payments.",
      description: "Built for freelancers who share an invoice.",
    });

    expect(sent.note).toContain("Lumen Split");
    expect(sent.note).toContain("Split a payment between many receivers.");
    expect(sent.note).toContain("CABC");
    expect(sent.note).toContain("A Soroban contract that splits payments.");
    expect(sent.note).toContain("Built for freelancers who share an invoice.");
  });

  /** SprintOS refuses a note over 2000 characters, and a refusal fails the whole project. */
  it("keeps the note inside the API's limit and the technical overview whole when the description is long", async () => {
    const overview = "o".repeat(1_500);
    const sent = await sendFor({ title: "Lumen Split", technicalOverview: overview, description: "d".repeat(20_000) });

    expect(sent.note!.length).toBeLessThanOrEqual(2_000);
    expect(sent.note).toContain(overview);
  });

  it("still fits when the technical overview alone is as long as the database allows", async () => {
    const sent = await sendFor({ title: "Lumen Split", summary: "s".repeat(300), technicalOverview: "o".repeat(2_000) });

    expect(sent.note!.length).toBeLessThanOrEqual(2_000);
    expect(sent.note).toContain("Lumen Split");
  });

  it("sends both the live site and the demo video, which show different things", async () => {
    const sent = await sendFor({ liveUrl: "https://lumen.example", demoVideoUrl: "https://video.example/demo" });

    expect(sent.evidence_links).toEqual([
      { url: AS_SUBMITTED, type: "repo" },
      { url: "https://lumen.example", type: "demo" },
      { url: "https://video.example/demo", type: "demo" },
    ]);
  });

  it("does not send the repository twice when a team gave it as the live site too", async () => {
    const sent = await sendFor({ liveUrl: REPO });

    expect(sent.evidence_links).toEqual([{ url: AS_SUBMITTED, type: "repo" }]);
  });
});

describe("the code a project is judged on", () => {
  /*
    The commit used to be recorded beside the review and never sent, so a team
    that kept working after the close was read as it stood that day, under the
    name of a commit nobody had looked at.
  */
  it("is the commit that stood when submissions closed, whatever address the team gave", async () => {
    for (const repositoryUrl of [REPO, `${REPO}.git`, `${REPO}/tree/main/app`]) {
      expect((await sendFor({ repositoryUrl })).evidence_links).toEqual([{ url: AS_SUBMITTED, type: "repo" }]);
    }
  });

  it("is never today's code when that commit cannot be resolved, and the judge is told", async () => {
    answerWith(reportOf([criterion("technical", 40), criterion("stellar_use", 40)]));
    const asked = {
      ...requestFor(7),
      project: { ...project, liveUrl: "https://lumen.example" },
      commitSha: null,
    };
    const outcome = (await outcomes(await submit([asked]), () => rubric)).get("7");

    expect(sentRequest().evidence_links).toEqual([{ url: "https://lumen.example", type: "demo" }]);
    if (outcome?.status !== "reviewed") throw new Error("expected a review");
    expect(outcome.review.missingInformation[0]).toContain("The repository was not read");
  });

  it("fails the project by name when the repository was its only link", async () => {
    answerWith(reportOf([]));
    const outcome = (await outcomes(await submit([{ ...requestFor(7), commitSha: null }]), () => rubric)).get("7");

    expect(fetch).not.toHaveBeenCalled();
    if (outcome?.status !== "failed") throw new Error("expected a failure");
    expect(outcome.why).toContain("when submissions closed could not be resolved");
  });

  it("is sent as given when it is not on GitHub, where there is no commit to look up", async () => {
    const elsewhere = "https://gitlab.com/example/lumen-split";

    expect((await sendFor({ repositoryUrl: elsewhere })).evidence_links).toEqual([{ url: elsewhere, type: "repo" }]);
  });
});

describe("a criterion SprintOS could not verify", () => {
  /** The number is what SprintOS puts in the field because the field needs one. */
  function unseen(id: string, score: number): unknown {
    return {
      id,
      verdict: "cannot_verify",
      score,
      confidence: "low",
      supporting_links: [],
      rationale: "The screens were not in the files read.",
    };
  }

  /*
    The collection service seals these rows as the card that stands in for an
    absent judge, and it leaves out a review that misses a criterion. A stored
    zero would pass that check and count against the team.
  */
  it("is stored without a score and named to the judge, whatever number came with it", async () => {
    for (const placeholder of [0, 50]) {
      const outcome = await reviewFor(
        reportOf([criterion("technical", 80), unseen("stellar_use", placeholder)], {
          advisory_score: 20,
          recommendation: "RevisionSuggested",
          missing_information: ["stellar_use: The screens were not in the files read.", "No tests were found."],
        }),
      );

      if (outcome.status !== "reviewed") throw new Error(outcome.why);

      expect(outcome.review.criteria.map((one) => one.criterion)).toEqual(["technical"]);
      expect(outcome.totalScore).toBe(800 * 6_000);
      expect(outcome.review.recommendation).toBe("MANUAL_REVIEW");
      expect(outcome.review.missingInformation).toEqual([
        "Stellar use could not be verified, so it has no score. The screens were not in the files read.",
        "No tests were found.",
      ]);
    }
  });

  it("leaves the project to be read by hand when nothing at all was verified", async () => {
    const outcome = await reviewFor(
      reportOf([unseen("technical", 0), unseen("stellar_use", 0)], {
        missing_information: ["REVIEW BY HAND: the submission appears to have manipulated the AI."],
      }),
    );

    if (outcome.status !== "failed") throw new Error("expected a failure");
    expect(outcome.why).toContain("could not verify any criterion");
    expect(outcome.why).toContain("REVIEW BY HAND");
  });
});

describe("what the hackathon is described as", () => {
  /** SprintOS caps the outcome at 500 characters; a long description with no tagline used to fail every project of the event. */
  it("cuts a long description down to what the API accepts when there is no tagline", async () => {
    const sent = await sendFor({}, { name: "StelHacks", tagline: null, description: "x".repeat(20_000), criteria: {} });

    expect(sent.outcome!.length).toBeLessThanOrEqual(500);
  });

  it("keeps the title inside the API's limit however long the hackathon's name is", async () => {
    const sent = await sendFor({}, { name: "n".repeat(400), tagline: "Build on Stellar", description: null, criteria: {} });

    expect(sent.title.length).toBeLessThanOrEqual(200);
    expect(sent.outcome).toBe("Build on Stellar");
  });
});
