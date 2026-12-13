import { describe, expect, it } from "vitest";

import { TOPIC_LIMIT, topTopics } from "./topics";

describe("the topics offered as filters", () => {
  /* A hundred events with a hundred one off words must still be one row. */
  it("stop at a fixed number however many topics exist", () => {
    const used = new Map(Array.from({ length: 100 }, (_, at) => [`topic${at}`, 1] as const));

    expect(topTopics(used)).toHaveLength(TOPIC_LIMIT);
  });

  it("put the most used first", () => {
    const used = new Map([
      ["defi", 2],
      ["payments", 9],
      ["soroban", 5],
    ]);

    expect(topTopics(used)).toEqual(["payments", "soroban", "defi"]);
  });

  it("break a tie by name so the row does not shuffle between loads", () => {
    expect(
      topTopics(
        new Map([
          ["zk", 3],
          ["ai", 3],
        ]),
      ),
    ).toEqual(["ai", "zk"]);
  });
});
