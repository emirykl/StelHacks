import { describe, expect, it } from "vitest";

import { judgesBehind, reminderDue, reminderText } from "../src/reminders.js";

const CLOSE = 1_000_000;

describe("when a judge is reminded", () => {
  it("not before the last hour", () => {
    expect(reminderDue(CLOSE - 61 * 60, CLOSE)).toBeNull();
  });

  it("an hour out, half an hour out and five minutes out", () => {
    expect(reminderDue(CLOSE - 60 * 60, CLOSE)).toBe(60);
    expect(reminderDue(CLOSE - 30 * 60, CLOSE)).toBe(30);
    expect(reminderDue(CLOSE - 5 * 60, CLOSE)).toBe(5);
  });

  /* A round that slipped past the thirty minute mark still sends that one,
     and only that one, rather than the hour's as well. */
  it("with the closest nudge when a round arrives late", () => {
    expect(reminderDue(CLOSE - 12 * 60, CLOSE)).toBe(30);
  });

  it("never after the close", () => {
    expect(reminderDue(CLOSE, CLOSE)).toBeNull();
    expect(reminderDue(CLOSE + 60, CLOSE)).toBeNull();
  });
});

describe("who is reminded", () => {
  const projects = [
    { team: 1, track: "payments" },
    { team: 2, track: "payments" },
    { team: 3, track: "defi" },
  ];

  it("a judge with projects left on their own tracks, with how many", () => {
    expect(
      judgesBehind([{ judge: "GA", tracks: ["payments"] }], projects, [{ judge: "GA", team: 1 }]),
    ).toEqual([{ judge: "GA", left: 1 }]);
  });

  /* Finished judges are left alone; a nudge after the work is done reads as
     the platform not knowing what they did. */
  it("not a judge who has scored everything they were given", () => {
    expect(
      judgesBehind(
        [{ judge: "GA", tracks: ["defi"] }],
        projects,
        [{ judge: "GA", team: 3 }],
      ),
    ).toEqual([]);
  });

  it("without counting another judge's cards or another track's projects", () => {
    expect(
      judgesBehind(
        [{ judge: "GA", tracks: ["defi"] }],
        projects,
        [{ judge: "GB", team: 3 }, { judge: "GA", team: 1 }],
      ),
    ).toEqual([{ judge: "GA", left: 1 }]);
  });
});

describe("what the reminder says", () => {
  it("names the time left and the count", () => {
    expect(reminderText(60, 3).heading).toBe("Judging closes in 1 hour");
    expect(reminderText(5, 1).detail).toContain("1 project to score");
    expect(reminderText(30, 2).detail).toContain("2 projects to score");
  });
});
