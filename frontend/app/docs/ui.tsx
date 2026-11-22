import Link from "next/link";
import type { ReactNode } from "react";

import { PAGES, hrefOf, pageOf } from "./nav";

/**
 * The handful of shapes a docs page is built from.
 *
 * Kept small on purpose. A page here is prose with headings, and every extra
 * component is one more way two pages that say similar things end up looking
 * different.
 */

/** The top of a page: its group, its title and the line under it. */
export function Page({ slug, children }: { slug: string; children: ReactNode }) {
  const page = pageOf(slug);

  if (page === undefined) {
    throw new Error(`No docs page called ${slug}`);
  }

  const at = PAGES.findIndex((one) => one.slug === slug);
  const before = PAGES[at - 1];
  const after = PAGES[at + 1];

  return (
    <article className="min-w-0 flex-1">
      <p className="text-[0.875rem] font-semibold text-signal-deep">{page.group}</p>

      <h1 className="mt-2 text-[clamp(2rem,4vw,2.75rem)] leading-tight">{page.title}</h1>

      <p className="mt-3 max-w-[40rem] text-[1.125rem] leading-relaxed text-ink-soft">{page.summary}</p>

      <div className="docs-prose mt-10">{children}</div>

      <nav aria-label="More pages" className="mt-16 grid gap-3 border-t border-rule pt-8 sm:grid-cols-2">
        {before !== undefined ? (
          <Link
            href={hrefOf(before.slug)}
            className="group rounded-[1rem] p-4 ring-1 ring-inset ring-rule transition-colors duration-150 ease-settle hover:bg-paper-sunk"
          >
            <span className="text-[0.8125rem] text-ink-faint">← Previous</span>
            <span className="mt-1 block font-semibold text-ink">{before.title}</span>
          </Link>
        ) : (
          <span />
        )}

        {after !== undefined && (
          <Link
            href={hrefOf(after.slug)}
            className="group rounded-[1rem] p-4 text-right ring-1 ring-inset ring-rule transition-colors duration-150 ease-settle hover:bg-paper-sunk"
          >
            <span className="text-[0.8125rem] text-ink-faint">Next →</span>
            <span className="mt-1 block font-semibold text-ink">{after.title}</span>
          </Link>
        )}
      </nav>
    </article>
  );
}

/** A section heading, with the anchor "On this page" links to. */
export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="group mt-12 scroll-mt-24 text-[1.5rem] leading-snug first:mt-0">
      <a href={`#${id}`} className="no-underline">
        {children}
        <span aria-hidden className="ml-2 text-ink-faint opacity-0 transition-opacity group-hover:opacity-100">
          #
        </span>
      </a>
    </h2>
  );
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="mt-8 text-[1.125rem] font-semibold">{children}</h3>;
}

/** A note set apart from the text, in one of three moods. */
export function Callout({
  tone = "note",
  title,
  children,
}: {
  tone?: "note" | "tip" | "warning";
  title?: string;
  children: ReactNode;
}) {
  const look = {
    note: "bg-paper-sunk ring-rule",
    tip: "bg-verified/8 ring-verified/30",
    warning: "bg-signal/15 ring-signal-deep/40",
  }[tone];

  const mark = { note: "i", tip: "✓", warning: "!" }[tone];

  return (
    <div className={`my-6 flex gap-3 rounded-[1rem] p-4 ring-1 ring-inset ${look}`}>
      <span
        aria-hidden
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-ink text-[0.6875rem] font-bold text-paper"
      >
        {mark}
      </span>

      <div className="min-w-0 text-[0.9375rem] leading-relaxed text-ink [&>p+p]:mt-2">
        {title !== undefined && <p className="font-semibold">{title}</p>}
        {children}
      </div>
    </div>
  );
}

/** A grid of links to other pages, each with its own one line summary. */
export function Cards({ slugs }: { slugs: string[] }) {
  return (
    <div className="my-6 grid gap-3 sm:grid-cols-2">
      {slugs.map((slug) => {
        const page = pageOf(slug);

        if (page === undefined) {
          return null;
        }

        return (
          <Link
            key={slug}
            href={hrefOf(slug)}
            className="group rounded-[1rem] p-5 no-underline ring-1 ring-inset ring-rule transition-all duration-150 ease-settle hover:-translate-y-px hover:bg-paper-sunk hover:ring-ink/30"
          >
            <span className="flex items-center justify-between font-semibold text-ink">
              {page.title}
              <span aria-hidden className="text-ink-faint transition-transform group-hover:translate-x-0.5">
                →
              </span>
            </span>
            <span className="mt-1.5 block text-[0.9375rem] leading-snug text-ink-soft">{page.summary}</span>
          </Link>
        );
      })}
    </div>
  );
}

/** Points that are not links: a title and a sentence each. */
export function Features({ items }: { items: { title: string; text: string }[] }) {
  return (
    <div className="my-6 grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.title} className="rounded-[1rem] bg-paper-sunk p-5">
          <p className="font-semibold text-ink">{item.title}</p>
          <p className="mt-1.5 text-[0.9375rem] leading-snug text-ink-soft">{item.text}</p>
        </div>
      ))}
    </div>
  );
}

/** Numbered steps, for anything that has to happen in order. */
export function Steps({ items }: { items: { title: string; text: ReactNode }[] }) {
  return (
    <ol className="my-6 grid gap-0">
      {items.map((item, index) => (
        <li key={item.title} className="relative flex gap-4 pb-6 last:pb-0">
          {index < items.length - 1 && (
            <span aria-hidden className="absolute left-[0.8125rem] top-8 bottom-1 w-px bg-rule" />
          )}

          <span className="grid size-[1.75rem] shrink-0 place-items-center rounded-full bg-ink text-[0.8125rem] font-semibold text-paper tabular">
            {index + 1}
          </span>

          <div className="min-w-0 pt-0.5">
            <p className="font-semibold text-ink">{item.title}</p>
            <div className="mt-1 text-[0.9375rem] leading-relaxed text-ink-soft">{item.text}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** A two column table of a term and what it means. */
export function Terms({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="my-6 overflow-hidden rounded-[1rem] ring-1 ring-inset ring-rule">
      {rows.map(([term, meaning], index) => (
        <div key={index} className="grid gap-1 border-b border-rule px-5 py-3.5 last:border-b-0 sm:grid-cols-[11rem_1fr] sm:gap-6">
          <dt className="font-semibold text-ink">{term}</dt>
          <dd className="text-[0.9375rem] leading-relaxed text-ink-soft">{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A literal value somebody may want to copy, like a contract address. */
export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-[0.375rem] bg-paper-sunk px-1.5 py-0.5 font-mono text-[0.8125rem] text-ink ring-1 ring-inset ring-rule">
      {children}
    </code>
  );
}

/** A question and its answer, folded until somebody opens it. */
export function Question({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="group border-b border-rule py-4 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink">
        {q}
        <span aria-hidden className="text-ink-faint transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="mt-2 text-[0.9375rem] leading-relaxed text-ink-soft">{children}</div>
    </details>
  );
}
