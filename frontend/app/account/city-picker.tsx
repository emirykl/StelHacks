"use client";

import { useEffect, useId, useState } from "react";

/**
 * A city, typed freely, with the chosen country's cities offered underneath.
 *
 * The list is drawn here rather than left to the browser's own `datalist`,
 * which looked different in every browser and matched letters literally, so
 * "istanbul" and "izmir" found nothing. The box takes any answer: a town that
 * is not on the list is still where somebody lives.
 */

/** Enough to choose from without covering the rest of the form. */
const SHOWN = 6;

export function CityPicker({
  country,
  initial,
  onPick,
}: {
  country: string;
  initial: string;
  /** Choosing from the list changes the box without the form hearing of it. */
  onPick: () => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState(initial);
  const [cities, setCities] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);

  useEffect(() => {
    if (country === "") {
      return;
    }

    let alive = true;

    void fetch(`/api/cities?country=${country}`)
      .then((answer) => (answer.ok ? (answer.json() as Promise<string[]>) : []))
      .then((names) => {
        if (alive) {
          setCities(names);
        }
      })
      .catch(() => undefined);

    return () => {
      alive = false;
    };
  }, [country]);

  const wanted = plain(typed);
  /* Names that start with what was typed come before names that only contain
     it. The list itself is already largest first. */
  const found = [
    ...cities.filter((name) => plain(name).startsWith(wanted)),
    ...cities.filter((name) => plain(name).indexOf(wanted) > 0),
  ].slice(0, SHOWN);
  const showing = open && found.length > 0 && !(found.length === 1 && found[0] === typed);

  function pick(name: string) {
    setTyped(name);
    setOpen(false);
    setAt(-1);
    onPick();
  }

  return (
    <div className="relative grid gap-1.5">
      <label htmlFor={id} className="text-[0.875rem] font-semibold text-ink">
        City
      </label>

      <input
        id={id}
        name="city"
        value={typed}
        maxLength={60}
        placeholder="Type your city"
        autoComplete="off"
        role="combobox"
        aria-expanded={showing}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={showing && at >= 0 ? `${id}-${at}` : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setTyped(event.target.value);
          setOpen(true);
          setAt(-1);
        }}
        onKeyDown={(event) => {
          if (!showing) {
            return;
          }

          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setAt((now) => (now + step + found.length) % found.length);
          } else if (event.key === "Enter" && found[at] !== undefined) {
            event.preventDefault();
            pick(found[at]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        className="h-11 w-full rounded-[0.875rem] bg-paper px-3.5 text-[1rem] text-ink outline-none ring-1 ring-inset ring-ink/80 transition-shadow duration-150 ease-settle focus:ring-2 focus:ring-ink"
      />

      {showing && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="Cities"
          className="absolute inset-x-0 top-full z-10 mt-1.5 overflow-hidden rounded-[0.875rem] bg-paper py-1.5 shadow-[0_18px_40px_-24px_oklch(19%_0.008_60/0.5)] ring-1 ring-rule"
        >
          {found.map((name, index) => (
            <li
              key={name}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === at}
              /* Before the box loses focus, which would close the list from
                 under the press. */
              onMouseDown={(event) => {
                event.preventDefault();
                pick(name);
              }}
              onMouseEnter={() => setAt(index)}
              className={`cursor-pointer px-3.5 py-2 text-[1rem] text-ink ${index === at ? "bg-paper-sunk" : ""}`}
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Letters with their marks and case taken off, so "istanbul" finds "İstanbul". */
function plain(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ı/g, "i")
    .trim();
}
