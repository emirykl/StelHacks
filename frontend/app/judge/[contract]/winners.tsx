"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "../../components/primitives";
import { SpecLabel } from "../../components/spec";
import type { AiReview } from "../../../lib/ai-review";
import type { Card } from "../../../lib/project";
import type { Tier } from "../../../lib/rules";
import type { Rubric } from "../../../lib/rubric";
import { finalistsOf, marksFromAi, orderConflicts, placesFor, totalOf } from "../../../lib/winners";
import { titleOf } from "../../../lib/words";

/** Marks out of each criterion's weight, by team and then criterion. */
export type Picked = Record<number, Record<string, number>>;

/**
 * The last step of the AI review: the judge's own winners, per track.
 *
 * The list is cut to as many projects as the track pays and starts in the AI's
 * order with the AI's scores, because that is where the judge's reading
 * started. Both are the judge's to change. What they cannot do is hand in an
 * order their own scores contradict: the contract ranks by score alone, so a
 * project on 99 placed above one on 100 would silently come second. The check
 * runs here, before anything is signed, because a sealed card cannot be
 * replaced.
 *
 * Selecting does not sign anything. It opens the chosen projects' scoresheets
 * filled in with these marks, and each one is still sealed by the judge's
 * wallet, the same as a card typed from nothing.
 */
export function Winners({
  reviews,
  tiers,
  rubric,
  cards,
  trackOf,
  onSelect,
}: {
  reviews: AiReview[];
  tiers: Tier[];
  rubric: Rubric[];
  cards: Record<number, Card>;
  trackOf: (team: number) => string;
  onSelect: (picked: Picked) => void;
}) {
  const tracks = rubric.filter((track) => placesFor(tiers, track.track) > 0);

  /* The review each mark starts from: the deep read where the judge asked for
     one, the quick one otherwise. */
  const readOf = useMemo(() => {
    const best = new Map<number, AiReview>();

    for (const review of reviews) {
      if (review.totalScore !== null && (review.stage === "deep" || !best.has(review.team))) {
        best.set(review.team, review);
      }
    }

    return best;
  }, [reviews]);

  const suggested = useMemo(
    () =>
      Object.fromEntries(
        tracks.map((track) => [
          track.track,
          finalistsOf(reviews, track.track, trackOf, placesFor(tiers, track.track)),
        ]),
      ) as Record<string, number[]>,
    // trackOf is rebuilt every render; the reviews and rubric behind it are what matter.
    [reviews, tiers, rubric],
  );

  const [order, setOrder] = useState<Record<string, number[]>>(suggested);
  const [marks, setMarks] = useState<Record<number, Record<string, string>>>({});

  useEffect(() => {
    setOrder(suggested);
  }, [suggested]);

  if (tracks.length === 0 || Object.values(suggested).every((teams) => teams.length === 0)) {
    return null;
  }

  const criteriaOf = (track: string) => rubric.find((one) => one.track === track)?.criteria ?? [];

  /* What the judge sees in each box: their own edit, or the AI's mark. */
  const markOf = (team: number, track: string): Record<string, number> => {
    const fromAi = marksFromAi(readOf.get(team)?.criteria ?? [], criteriaOf(track));
    const typed = marks[team] ?? {};

    return Object.fromEntries(
      Object.entries(fromAi).map(([id, mark]) => [
        id,
        typed[id] === undefined ? mark : Number(typed[id]) || 0,
      ]),
    );
  };

  const conflictsOf = (track: string) => {
    const teams = order[track] ?? [];
    const totals = new Map(teams.map((team) => [team, totalOf(markOf(team, track))]));

    return orderConflicts(teams, totals);
  };

  const overWeight = (team: number, track: string) =>
    criteriaOf(track).some((criterion) => {
      const mark = markOf(team, track)[criterion.id] ?? 0;

      return mark < 0 || mark > criterion.weightBps / 100;
    });

  const blocked = tracks.some(
    (track) =>
      conflictsOf(track.track).length > 0 ||
      (order[track.track] ?? []).some((team) => overWeight(team, track.track)),
  );

  function move(track: string, at: number, by: -1 | 1) {
    const teams = [...(order[track] ?? [])];
    const to = at + by;

    if (to < 0 || to >= teams.length) {
      return;
    }

    [teams[at], teams[to]] = [teams[to]!, teams[at]!];
    setOrder({ ...order, [track]: teams });
  }

  function select() {
    const picked: Picked = {};

    for (const track of tracks) {
      for (const team of order[track.track] ?? []) {
        picked[team] = markOf(team, track.track);
      }
    }

    onSelect(picked);
  }

  return (
    <div className="rounded-[1.25rem] bg-paper p-6 ring-2 ring-ink sm:p-8">
      <SpecLabel>Winners</SpecLabel>

      <p className="mt-3 max-w-[42rem] text-[0.9375rem] leading-relaxed text-ink-soft">
        The best of the AI ranking, as many as each track pays. Change any
        score or the order. The order has to follow your scores, because the
        contract ranks by score: a project you place higher cannot have a lower
        total.
      </p>

      <div className="mt-6 space-y-8">
        {tracks.map((track) => {
          const teams = order[track.track] ?? [];
          const conflicts = conflictsOf(track.track);
          const criteria = criteriaOf(track.track);

          if (teams.length === 0) {
            return null;
          }

          return (
            <section key={track.track}>
              <h3 className="text-[1.125rem] font-semibold text-ink">{titleOf(track.track)}</h3>

              <ol className="mt-3 space-y-3">
                {teams.map((team, at) => {
                  const current = markOf(team, track.track);
                  const wrong = conflicts.some((one) => one.above === team || one.below === team);

                  return (
                    <li
                      key={team}
                      className={`rounded-[1rem] p-4 ring-1 ${wrong ? "bg-broken/5 ring-broken/50" : "bg-paper-sunk ring-rule"}`}
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="tabular w-12 text-[0.9375rem] font-semibold text-ink">
                          #{at + 1}
                        </span>

                        <span className="min-w-0 flex-1 truncate text-[1rem] font-semibold text-ink">
                          {cards[team]?.title ?? `Team ${team}`}
                        </span>

                        <span className="tabular text-[1rem] text-ink">
                          {totalOf(current).toFixed(1)}
                          <span className="text-ink-faint"> / 100</span>
                        </span>

                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            intent="ghost"
                            disabled={at === 0}
                            aria-label="Move up"
                            onClick={() => move(track.track, at, -1)}
                          >
                            ↑
                          </Button>
                          <Button
                            size="sm"
                            intent="ghost"
                            disabled={at === teams.length - 1}
                            aria-label="Move down"
                            onClick={() => move(track.track, at, 1)}
                          >
                            ↓
                          </Button>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-3">
                        {criteria.map((criterion) => {
                          const worth = criterion.weightBps / 100;

                          return (
                            <label key={criterion.id} className="flex items-center gap-2">
                              <span className="label text-ink-faint">{titleOf(criterion.id)}</span>
                              <input
                                inputMode="decimal"
                                value={marks[team]?.[criterion.id] ?? String(current[criterion.id] ?? 0)}
                                onChange={(event) =>
                                  setMarks({
                                    ...marks,
                                    [team]: {
                                      ...marks[team],
                                      [criterion.id]: event.target.value
                                        .replace(",", ".")
                                        .replace(/[^0-9.]/g, "")
                                        .replace(/^(\d*\.\d).*$/, "$1"),
                                    },
                                  })
                                }
                                className="tabular h-9 w-16 rounded-[0.5rem] bg-paper px-2 text-right text-[0.9375rem] text-ink ring-1 ring-inset ring-rule outline-none focus:ring-2 focus:ring-ink"
                              />
                              <span className="label text-ink-faint">/ {worth}</span>
                            </label>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ol>

              {conflicts.length > 0 && (
                <p role="alert" className="mt-3 text-[0.9375rem] leading-relaxed text-broken">
                  {conflicts
                    .map(
                      (one) =>
                        `${cards[one.above]?.title ?? `Team ${one.above}`} is placed above ${cards[one.below]?.title ?? `Team ${one.below}`} but has a lower total.`,
                    )
                    .join(" ")}{" "}
                  Raise its scores, lower the other&rsquo;s, or swap them.
                </p>
              )}
            </section>
          );
        })}
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-4 border-t border-rule pt-5">
        <Button disabled={blocked} onClick={select}>
          Select winners
        </Button>

        <span className="text-[0.875rem] text-ink-faint">
          Opens their scoresheets filled in. You sign each one with your wallet.
        </span>
      </div>
    </div>
  );
}
