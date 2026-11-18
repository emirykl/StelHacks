"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";

import { Measure } from "../../components/primitives";
import { TABS, TAB_NAMES, type Tab } from "./tab";

/**
 * The four ways to read one hackathon.
 *
 * Every tab is rendered on the server with the page and streamed in behind
 * its own boundary, so choosing one only shows what is already there. When a
 * tab was a link, each press was a round trip that redrew the whole page, and
 * for the few seconds it took the reader was left looking at the old tab as if
 * the new one were empty. The query still follows the choice, so a link to
 * the builds can be sent to somebody and opens on the builds.
 *
 * The rule that keeps them honest is that each tab is a different question
 * about the same event, not a different page. Everything above them, the
 * banner, the prize, the deadline, stays put while they change, because those
 * are the facts the whole page is about.
 */

export function Tabs({
  at,
  counts,
  panels,
}: {
  at: Tab;
  /** Shown beside a tab that has a number worth knowing before opening it. */
  counts: Partial<Record<Tab, number | null>>;
  panels: Record<Tab, ReactNode>;
}) {
  const [chosen, setChosen] = useState<Tab>(at);

  /* A link elsewhere on the page that names a tab still lands on it. */
  useEffect(() => setChosen(at), [at]);

  /* The back button walks the query, so it walks the tabs too. */
  useEffect(() => {
    const follow = () => {
      const asked = new URLSearchParams(window.location.search).get("tab");

      setChosen(TABS.includes(asked as Tab) ? (asked as Tab) : "details");
    };

    window.addEventListener("popstate", follow);

    return () => window.removeEventListener("popstate", follow);
  }, []);

  function choose(tab: Tab) {
    if (tab === chosen) {
      return;
    }

    setChosen(tab);

    const url = new URL(window.location.href);

    url.searchParams.set("tab", tab);
    window.history.pushState(window.history.state, "", url);
  }

  return (
    <>
      <div className="sticky top-16 z-[5] border-b border-rule bg-paper/85 backdrop-blur-xl">
        <Measure wide>
          {/* Scrolls sideways on a narrow screen rather than wrapping onto a
              second line. A tab bar that becomes two rows stops reading as one
              control and starts reading as a menu. */}
          <nav
            aria-label="This hackathon"
            className="-mx-6 flex gap-1 overflow-x-auto px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {TABS.map((tab) => (
              <One
                key={tab}
                tab={tab}
                chosen={tab === chosen}
                count={counts[tab] ?? null}
                onChoose={() => choose(tab)}
              />
            ))}
          </nav>
        </Measure>
      </div>

      {TABS.map((tab) => (
        <div key={tab} hidden={tab !== chosen}>
          {panels[tab]}
        </div>
      ))}
    </>
  );
}

/**
 * One tab, and whether it is the one being read.
 *
 * The rule underneath is a single shared element rather than a border on
 * whichever tab is current, so choosing another slides it across. It is the
 * same idea as the filter's marker and for the same reason: a thing that moves
 * can be followed, and being able to follow it is what tells somebody their
 * click landed.
 */
function One({
  tab,
  chosen,
  count,
  onChoose,
}: {
  tab: Tab;
  chosen: boolean;
  count: number | null;
  onChoose: () => void;
}) {
  const still = useReducedMotion();

  return (
    <a
      href={`?tab=${tab}`}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
          return;
        }

        event.preventDefault();
        onChoose();
      }}
      aria-current={chosen ? "page" : undefined}
      className={`relative flex shrink-0 items-center gap-2 px-4 py-4 text-[1rem] transition-colors duration-150 ease-settle ${
        chosen ? "text-ink" : "text-ink-soft hover:text-ink"
      }`}
    >
      {TAB_NAMES[tab]}

      {count !== null && (
        <span
          className={`label rounded-[0.375rem] px-1.5 py-0.5 ${
            chosen ? "bg-ink text-paper" : "bg-paper-sunk text-ink-faint"
          }`}
        >
          {count}
        </span>
      )}

      {chosen && (
        <motion.span
          aria-hidden
          layoutId="tab-rule"
          className="absolute inset-x-0 bottom-0 h-0.5 bg-ink"
          transition={
            still ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 38, mass: 0.6 }
          }
        />
      )}
    </a>
  );
}
