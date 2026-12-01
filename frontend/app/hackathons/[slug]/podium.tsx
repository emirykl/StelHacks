"use client";

import type { ReactNode } from "react";

/**
 * The top three, standing where everybody already knows to look for them.
 *
 * A results table gives every place the same row, which is right for a document
 * and wrong for the moment somebody opens this page. Winning is not one more
 * value in a column, and a reader looking for who won should not have to
 * compare percentages to find out.
 *
 * First is centre and tallest, second to its left, third to its right, the
 * arrangement anybody has seen since they were a child, so it reads before it
 * is read. Everything past third is a plain row under it, because fourth is a
 * result rather than a podium, and a prize table of five should not turn into
 * five pedestals.
 *
 * The same stage is drawn before judging closes, with the places empty and the
 * prize on each block, so the tab looks like what it will become rather than a
 * grid of cards that is replaced by something else on the day.
 */

export interface Spot {
  rank: number;
  /** Null while nobody holds the place yet. */
  name: string | null;
  image: string | null;
  /** The line under the name: a score, or that it is still to come. */
  detail: ReactNode;
  /** What the place pays, when the prize table pays it. */
  prize?: ReactNode;
  paid?: boolean;
}

/* Gold, silver and bronze are the one place this product spends colours it does
   not use elsewhere: a podium in three shades of ink reads as a bar chart. */
const MEDAL = [
  {
    block: "bg-gradient-to-b from-[#f7d35c] to-[#e9b730] text-ink",
    ring: "ring-[#e9b730]",
    height: "h-44 sm:h-52",
  },
  {
    block: "bg-gradient-to-b from-[#e4e4e7] to-[#c4c4cc] text-ink",
    ring: "ring-[#c4c4cc]",
    height: "h-32 sm:h-36",
  },
  {
    block: "bg-gradient-to-b from-[#e3a86c] to-[#c98444] text-ink",
    ring: "ring-[#c98444]",
    height: "h-24 sm:h-28",
  },
];

export function Podium({ spots }: { spots: Spot[] }) {
  const top = spots.filter((spot) => spot.rank <= 3).sort((a, b) => a.rank - b.rank);

  if (top.length === 0) {
    return null;
  }

  /* Second, first, third: the order they stand in rather than the order they
     placed. A missing place keeps its width so first stays in the middle. */
  const standing = [top[1], top[0], top[2]];

  return (
    <ol className="mx-auto flex max-w-[40rem] items-end justify-center gap-2 sm:gap-4">
      {standing.map((spot, index) =>
        spot === undefined ? (
          <li key={index} className="flex-1" aria-hidden />
        ) : (
          <Step key={spot.rank} spot={spot} />
        ),
      )}
    </ol>
  );
}

function Step({ spot }: { spot: Spot }) {
  const medal = MEDAL[spot.rank - 1];
  const first = spot.rank === 1;

  return (
    <li className="flex min-w-0 flex-1 flex-col items-center">
      {first && (
        <svg viewBox="0 0 24 16" className="mb-1 h-5 w-7 text-[#e9b730]" aria-hidden>
          <path d="M2 14 0 3l6 4 6-7 6 7 6-4-2 11z" fill="currentColor" />
        </svg>
      )}

      {/* The project's own mark, as it appears everywhere else, ringed in the
          colour of the place. An empty place shows a question rather than a
          hatch, because it is not missing, it is not decided yet. */}
      <div
        className={`overflow-hidden rounded-full bg-paper ring-4 ${medal.ring} ${
          first ? "size-20 sm:size-24" : "size-16 sm:size-20"
        }`}
      >
        {spot.image !== null ? (
          <img src={spot.image} alt="" className="size-full object-cover" />
        ) : spot.name !== null ? (
          <div className="grid size-full place-items-center bg-paper-sunk text-[1.5rem] font-bold text-ink-soft">
            {spot.name.charAt(0).toUpperCase()}
          </div>
        ) : (
          <div className="grid size-full place-items-center bg-paper-sunk text-[1.75rem] font-bold text-ink-faint">
            ?
          </div>
        )}
      </div>

      <p
        className={`mt-3 w-full truncate text-center font-semibold ${
          spot.name === null ? "text-ink-faint" : "text-ink"
        } ${first ? "text-[1.0625rem]" : "text-[0.9375rem]"}`}
      >
        {spot.name ?? "To be announced"}
      </p>

      <div className="mb-3 mt-0.5 text-center text-[0.8125rem] text-ink-soft tabular">
        {spot.detail}
      </div>

      <div
        className={`flex w-full flex-col items-center justify-start gap-1 rounded-t-[0.875rem] pt-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.5)] ${medal.block} ${medal.height}`}
      >
        <span className="display text-[2.75rem] leading-none sm:text-[3.25rem]">{spot.rank}</span>
        {spot.prize !== undefined && (
          <span className="flex items-center gap-1 px-2 text-center text-[0.9375rem] font-semibold tabular sm:text-[1.0625rem]">
            {spot.prize}
          </span>
        )}
        {spot.paid === true && <span className="label mt-1 text-ink/70">paid</span>}
      </div>
    </li>
  );
}

/** Fourth place onward, written out plainly under the podium. */
export function Rest({ spots }: { spots: Spot[] }) {
  const rest = spots.filter((spot) => spot.rank > 3).sort((a, b) => a.rank - b.rank);

  if (rest.length === 0) {
    return null;
  }

  return (
    <ol className="mx-auto mt-8 max-w-[40rem] divide-y divide-rule rounded-[1rem] ring-1 ring-rule">
      {rest.map((spot) => (
        <li key={spot.rank} className="flex items-center gap-4 px-5 py-3">
          <span className="w-10 shrink-0 text-[0.9375rem] font-semibold text-ink-soft tabular">
            {ordinal(spot.rank)}
          </span>

          {spot.image !== null && (
            <img src={spot.image} alt="" className="size-8 shrink-0 rounded-full object-cover" />
          )}

          <span
            className={`min-w-0 flex-1 truncate text-[0.9375rem] ${
              spot.name === null ? "text-ink-faint" : "text-ink"
            }`}
          >
            {spot.name ?? "To be announced"}
          </span>

          {spot.name !== null && (
            <span className="text-[0.8125rem] text-ink-soft tabular">{spot.detail}</span>
          )}

          {spot.prize !== undefined && (
            <span className="flex items-center gap-1 text-[0.9375rem] font-semibold text-ink tabular">
              {spot.prize}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

export function ordinal(rank: number): string {
  const tens = rank % 100;

  if (tens >= 11 && tens <= 13) {
    return `${rank}th`;
  }

  return `${rank}${["th", "st", "nd", "rd"][rank % 10] ?? "th"}`;
}
