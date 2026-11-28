"use client";

import { useEffect, useState } from "react";

/**
 * When the reviewer last looked at the application queue, in this browser.
 *
 * The badge used to count every pending application, so it stayed red after
 * the queue had been read and an application was simply left for later. Now it
 * counts only what arrived since the last visit.
 */

const KEY = "stelhacks:applications-seen";
const EVENT = "stelhacks:applications-seen";

function seenAt(): string {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function useUnseen(arrivals: string[]): number {
  const [seen, setSeen] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setSeen(seenAt());

    read();
    window.addEventListener(EVENT, read);
    window.addEventListener("storage", read);

    return () => {
      window.removeEventListener(EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);

  /* Nothing until storage has been read, so the badge does not flash red on
     every page load for a queue that was already seen. */
  if (seen === null) {
    return 0;
  }

  const since = seen === "" ? 0 : Date.parse(seen);

  return arrivals.filter((at) => Date.parse(at) > since).length;
}

/** Rendered on the queue page: being there is having seen it. */
export function MarkApplicationsSeen() {
  useEffect(() => {
    window.localStorage.setItem(KEY, new Date().toISOString());
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return null;
}
