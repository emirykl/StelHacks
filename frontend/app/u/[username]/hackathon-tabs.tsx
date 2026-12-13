"use client";

import { useState } from "react";

type Which = "joined" | "organized";

/**
 * Joined and organized, switched in place.
 *
 * Both lists are already on the page, rendered by the server, so switching
 * only changes which one is shown. It used to be a link that asked the server
 * for the whole profile again, which read every hackathon's rules from the
 * chain on each press and made a tab feel like a page load. The address still
 * follows the choice, so either list can be sent to somebody.
 */
export function HackathonTabs({
  initial,
  counts,
  joined,
  organized,
}: {
  initial: Which;
  counts: Record<Which, number>;
  joined: React.ReactNode;
  organized: React.ReactNode;
}) {
  const [show, setShow] = useState<Which>(initial);

  function choose(which: Which) {
    setShow(which);

    const url = new URL(window.location.href);
    url.searchParams.set("show", which);
    window.history.replaceState(window.history.state, "", url);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-[1.375rem]">Hackathons</h2>

        <div
          role="tablist"
          aria-label="Which hackathons"
          className="inline-flex rounded-full bg-paper-sunk p-1 ring-1 ring-inset ring-rule"
        >
          {(
            [
              ["joined", "Joined"],
              ["organized", "Organized"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={show === key}
              onClick={() => choose(key)}
              className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-[0.9375rem] font-semibold transition-colors duration-150 ease-settle ${
                show === key
                  ? "bg-paper text-ink shadow-[0_1px_3px_rgb(0_0_0/0.08)] ring-1 ring-rule"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              {label}
              <span className="tabular text-[0.8125rem] text-ink-faint">{counts[key]}</span>
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel" hidden={show !== "joined"}>
        {joined}
      </div>
      <div role="tabpanel" hidden={show !== "organized"}>
        {organized}
      </div>
    </>
  );
}
