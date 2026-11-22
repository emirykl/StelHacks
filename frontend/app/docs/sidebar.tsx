"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { GROUPS, hrefOf } from "./nav";

/**
 * The docs' left column: a search box over the page list, then every page in
 * its group.
 *
 * The search filters this list rather than opening a modal. There are under
 * twenty pages, and a list that narrows as somebody types answers the question
 * without hiding the map they were reading.
 */
export function Sidebar() {
  const path = usePathname();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  /* ⌘K, or Ctrl K, which is where everybody's hand goes for search. */
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
        field.current?.focus();
      }
    }

    document.addEventListener("keydown", key);

    return () => document.removeEventListener("keydown", key);
  }, []);

  /* A phone closes the list once somebody has picked a page from it. */
  useEffect(() => setOpen(false), [path]);

  const words = query.trim().toLowerCase();

  const groups = GROUPS.map((group) => ({
    ...group,
    pages: group.pages.filter(
      (page) =>
        words === "" ||
        `${page.title} ${page.summary} ${page.keywords ?? ""}`.toLowerCase().includes(words),
    ),
  })).filter((group) => group.pages.length > 0);

  return (
    <aside className="lg:sticky lg:top-[5.5rem] lg:h-[calc(100vh-6.5rem)] lg:w-[15rem] lg:shrink-0 lg:overflow-y-auto lg:pb-8 [scrollbar-width:thin]">
      {/* Pinned to the top of the column, so search is in reach however far
          down the list somebody has scrolled. */}
      <div className="bg-paper pb-1 lg:sticky lg:top-0 lg:z-10">
      <label className="flex h-10 items-center gap-2.5 rounded-full bg-paper px-4 ring-1 ring-inset ring-rule transition-shadow duration-150 ease-settle focus-within:ring-ink">
        <svg
          aria-hidden
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          className="size-3.5 shrink-0 text-ink-faint"
        >
          <circle cx="6" cy="6" r="4.2" />
          <path d="M9.2 9.2 12.5 12.5" />
        </svg>

        <input
          ref={field}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          type="search"
          placeholder="Search docs"
          aria-label="Search the documentation"
          className="h-8 min-w-0 flex-1 bg-transparent text-[0.875rem] text-ink outline-none placeholder:text-ink-faint"
        />

        <kbd className="hidden rounded-[0.375rem] bg-paper-sunk px-1.5 py-0.5 font-mono text-[0.6875rem] text-ink-faint ring-1 ring-inset ring-rule sm:block">
          ⌘K
        </kbd>
      </label>
      </div>

      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="mt-3 flex w-full items-center justify-between rounded-[0.625rem] px-3 py-2 text-[0.9375rem] font-semibold text-ink ring-1 ring-inset ring-rule lg:hidden"
      >
        Menu
        <span aria-hidden className={`transition-transform ${open ? "rotate-180" : ""}`}>
          ⌄
        </span>
      </button>

      <nav
        aria-label="Documentation"
        className={`mt-6 grid gap-6 ${open || words !== "" ? "" : "hidden lg:grid"}`}
      >
        {groups.length === 0 && (
          <p className="px-3 text-[0.875rem] text-ink-soft">No page matches “{query}”.</p>
        )}

        {groups.map((group) => (
          <div key={group.name}>
            <p className="px-3 text-[0.8125rem] font-semibold text-ink">{group.name}</p>

            <ul className="mt-2 grid gap-0.5">
              {group.pages.map((page) => {
                const href = hrefOf(page.slug);
                const here = path === href;

                return (
                  <li key={page.slug}>
                    <Link
                      href={href}
                      aria-current={here ? "page" : undefined}
                      className={`block rounded-[0.625rem] px-3 py-1.5 text-[0.9375rem] transition-colors duration-150 ease-settle ${
                        here
                          ? "bg-signal/25 font-semibold text-ink"
                          : "text-ink-soft hover:bg-paper-sunk hover:text-ink"
                      }`}
                    >
                      {page.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
