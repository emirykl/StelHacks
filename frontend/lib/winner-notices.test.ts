import { describe, expect, it } from "vitest";

import type { Pick } from "./picks";
import { noticesDue, resultsNotice } from "./winner-notices";

const DAY = 86_400;

function due(pick: Partial<Pick> | null, left: number, more: { aiStandsIn?: boolean; tracks?: string[] } = {}) {
  return noticesDue({
    contract: "C1",
    hackathon: "Demo",
    now: 1_000_000,
    closes: 1_000_000 + left,
    aiStandsIn: more.aiStandsIn ?? true,
    bench: [
      { judge: "ana", tracks: ["payments"] },
      { judge: "ben", tracks: ["payments"] },
      { judge: "cem", tracks: ["defi"] },
    ],
    tracks: more.tracks ?? ["payments"],
    picks:
      pick === null
        ? {}
        : {
            payments: {
              track: "payments", round: 1, proposedBy: "ana", teams: [1], agreed: 1, refused: 0,
              status: "open", answered: ["ana"], ...pick,
            },
          },
    nameOf: (judge) => judge.toUpperCase(),
  });
}

describe("telling judges about winners", () => {
  /* The judge who wrote the list already agrees with it, and a judge of another
     track has no say in this one. */
  it("asks only the judges of that track who have not answered", () => {
    const [notice, ...rest] = due({}, 5 * DAY);

    expect(rest).toEqual([]);
    expect(notice!.to).toEqual(["ben"]);
    expect(notice!.detail).toContain("ANA has selected");
    expect(notice!.letter).toBeDefined();
  });

  /* Two lists sharing a name would leave the second one unannounced. */
  it("counts every new list as news", () => {
    expect(due({ round: 2 }, 5 * DAY)[0]!.once).not.toBe(due({ round: 1 }, 5 * DAY)[0]!.once);
  });

  it("asks the whole bench to choose again after a refusal, and says what happens otherwise", () => {
    const [notice] = due({ status: "refused" }, 5 * DAY);

    expect(notice!.to).toEqual(["ana", "ben"]);
    expect(notice!.detail).toContain("AI review will apply");
  });

  /* A judge reached with four minutes left needs one reminder, not four. */
  it("sends only the closest reminder", () => {
    expect(due(null, 4 * 60).map((one) => one.heading)).toEqual(["Judging closes in 5 minutes"]);
    expect(due(null, 20 * 3_600).map((one) => one.heading)).toEqual(["Judging closes in 24 hours"]);
  });

  it("sends no reminder once a track is decided, or when it has no projects", () => {
    expect(due({ status: "agreed" }, 60).some((one) => one.once.startsWith("closing"))).toBe(false);
    expect(due(null, 60, { tracks: [] })).toEqual([]);
  });

  /* The promise must not be made where the rules do not keep it. */
  it("does not promise the AI result where the rules leave it out", () => {
    expect(due(null, 60, { aiStandsIn: false })[0]!.detail).not.toContain("AI");
  });

  /* A bench that agreed early sees nothing happen for days. Without the date it
     reads as a payment that got stuck. */
  it("says once that judging is done and when the prizes are sent", () => {
    const [notice, ...rest] = due({ status: "agreed", agreed: 2 }, 5 * DAY);

    expect(rest).toEqual([]);
    expect(notice!.to).toEqual(["ana", "ben"]);
    expect(notice!.detail).toContain("The hackathon ends on 17 January 1970");
    expect(notice!.letter).toBeDefined();
  });
});

describe("telling participants the results are out", () => {
  /* One name for the whole event, so nobody is written to twice. */
  it("writes to everybody who took part, once", () => {
    const notice = resultsNotice("C1", "Demo", ["ana", "ben", "ana"]);

    expect(notice.to).toEqual(["ana", "ben"]);
    expect(notice.once).toBe("results:C1");
    expect(notice.heading).toContain("Demo");
  });
});
