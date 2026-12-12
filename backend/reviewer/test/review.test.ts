import { MAX_WEIGHTED_SCORE } from "@stelhacks/sdk";
import { describe, expect, it } from "vitest";

import type { Criterion } from "../src/chain.js";
import { validate, weightedTotal } from "../src/schema.js";

const rubric: Criterion[] = [
  { id: "technical", weightBps: 6_000 },
  { id: "stellar_use", weightBps: 4_000 },
];

function answer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    criteria: {
      technical: { score: 800, reason: "a real contract", evidence: ["src/lib.rs defines pay()"], concerns: [] },
      stellar_use: { score: 400, reason: "thin", evidence: [], concerns: ["no deployment"] },
    },
    report: "A payments contract with a thin frontend.",
    confidence: "medium",
    recommendation: "PASS",
    strengths: ["tests"],
    weaknesses: ["no deployment"],
    missingInformation: [],
    ...overrides,
  };
}

describe("the rubric the model answers against", () => {
  /** Without this a model could score a criterion the judges never agreed to,
   * or quietly skip one, and the stored total would still look plausible. */
  it("refuses a review that invents a criterion", () => {
    const invented = answer({
      criteria: { ...(answer()["criteria"] as object), vibes: { score: 1000, reason: "", evidence: ["x"], concerns: [] } },
    });

    expect(validate(invented, rubric)).toMatchObject({ ok: false });
  });

  it("refuses a review that drops a criterion", () => {
    const dropped = answer({ criteria: { technical: (answer()["criteria"] as Record<string, unknown>)["technical"] } });

    expect(validate(dropped, rubric)).toEqual({ ok: false, why: "stellar_use was not scored" });
  });

  it("refuses a score outside the contract's scale", () => {
    const over = answer();
    (over["criteria"] as Record<string, Record<string, unknown>>)["technical"]!["score"] = 1_001;

    expect(validate(over, rubric)).toMatchObject({ ok: false });
  });

  /** A well written description earning a high score by itself is the one
   * failure that would make the whole review worse than no review. */
  it("refuses a high score with nothing quoted to support it", () => {
    const unsupported = answer();
    (unsupported["criteria"] as Record<string, Record<string, unknown>>)["stellar_use"]!["score"] = 900;

    expect(validate(unsupported, rubric)).toEqual({
      ok: false,
      why: "stellar_use scored 900 with no evidence quoted",
    });
  });

  it("accepts a low score with no evidence, which is the honest answer to thin material", () => {
    expect(validate(answer(), rubric)).toMatchObject({ ok: true });
  });
});

describe("the total", () => {
  /** Dividing to a percentage here would be one more place that rounds, and a
   * fraction dropped twice is what decides close results. */
  it("is kept at MAX_WEIGHTED_SCORE scale, comparable to a judge's card", () => {
    const checked = validate(answer(), rubric);
    if (!checked.ok) throw new Error(checked.why);

    expect(weightedTotal(checked.review.criteria, rubric)).toBe(800 * 6_000 + 400 * 4_000);

    const perfect = rubric.map((one) => ({ criterion: one.id, score: 1_000, reason: "", evidence: [], concerns: [] }));
    expect(weightedTotal(perfect, rubric)).toBe(MAX_WEIGHTED_SCORE);
  });
});

