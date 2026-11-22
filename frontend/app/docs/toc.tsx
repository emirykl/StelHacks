"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * "On this page", read off the article's own headings.
 *
 * Collected from the rendered page rather than declared beside it, so a
 * section added to a page shows up here without a second list to remember.
 * The heading nearest the top of the window is the one marked.
 */
export function Toc() {
  const path = usePathname();
  const [headings, setHeadings] = useState<{ id: string; text: string }[]>([]);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const found = Array.from(document.querySelectorAll<HTMLElement>("article h2[id]"));

    setHeadings(found.map((one) => ({ id: one.id, text: label(one) })));
    /* The last heading that has passed under the header is the one being
       read. At the very bottom the last heading wins, even when it is too
       short a section to ever reach the top. */
    function measure() {
      const bottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 4;
      const passed = found.filter((one) => one.getBoundingClientRect().top < 140);
      const current = bottom ? found[found.length - 1] : (passed[passed.length - 1] ?? found[0]);

      setActive(current?.id ?? null);
    }

    measure();
    window.addEventListener("scroll", measure, { passive: true });

    return () => window.removeEventListener("scroll", measure);
  }, [path]);

  if (headings.length === 0) {
    return null;
  }

  return (
    <aside className="hidden xl:sticky xl:top-[5.5rem] xl:block xl:h-fit xl:w-[13rem] xl:shrink-0">
      <p className="text-[0.8125rem] font-semibold text-ink">On this page</p>

      <ul className="mt-3 grid gap-1 border-l border-rule">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              className={`-ml-px block border-l py-1 pl-3 text-[0.875rem] transition-colors duration-150 ease-settle ${
                active === heading.id
                  ? "border-ink font-medium text-ink"
                  : "border-transparent text-ink-soft hover:text-ink"
              }`}
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ul>

      <a
        href="#top"
        className="mt-5 inline-block text-[0.8125rem] text-ink-faint transition-colors hover:text-ink"
      >
        ↑ Back to top
      </a>
    </aside>
  );
}

/** A heading's words, without the "#" anchor mark that shows on hover. */
function label(heading: HTMLElement): string {
  const copy = heading.cloneNode(true) as HTMLElement;

  copy.querySelectorAll("[aria-hidden]").forEach((mark) => mark.remove());

  return copy.textContent?.trim() ?? "";
}
