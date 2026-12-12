import { describe, expect, it } from "vitest";

import { asCriterionWords, canonicalCriteria, criteriaDigest } from "./criteria";

describe("criterion descriptions", () => {
  /* Without this, the same words typed in another order would hash to another
     digest and an honest organizer's event would look reworded. */
  it("hash the same whatever order they were written in", async () => {
    const one = { payments: { novelty: "New idea", technical: "Works" } };
    const other = { payments: { technical: "Works", novelty: "New idea" } };

    expect(canonicalCriteria(one)).toBe(canonicalCriteria(other));
    expect(await criteriaDigest(one)).toEqual(await criteriaDigest(other));
  });

  /* A reworded description is the whole thing the digest exists to catch. */
  it("hash differently once a description is reworded", async () => {
    const before = await criteriaDigest({ payments: { novelty: "New idea" } });
    const after = await criteriaDigest({ payments: { novelty: "Newer idea" } });

    expect(before).not.toEqual(after);
  });

  it("leave empty descriptions out and trim the rest", () => {
    expect(canonicalCriteria({ payments: { novelty: "  New idea ", technical: "  " } })).toBe(
      JSON.stringify({ payments: { novelty: "New idea" } }),
    );
  });

  /* Half a set kept would hash to something else and read as tampering. */
  it("refuse a stored value that is not text all the way down", () => {
    expect(asCriterionWords({ payments: { novelty: 3 } })).toBeNull();
    expect(asCriterionWords(["payments"])).toBeNull();
    expect(asCriterionWords({ payments: { novelty: "fine" } })).toEqual({
      payments: { novelty: "fine" },
    });
  });
});
