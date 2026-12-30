"use client";

import { useState } from "react";

import { offsetOf } from "../../lib/time-zone";

/**
 * Whose clock the two times above are on.
 *
 * Starts on the zone the browser is in, which is right for almost everybody,
 * and says so with its offset. It can be changed for an event run somewhere
 * other than where the form is being filled in.
 */
export function ZonePicker({ initial }: { initial: string }) {
  const [zones] = useState(() => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const all = new Set([here, "UTC", ...Intl.supportedValuesOf("timeZone")]);

    return {
      here,
      all: [...all]
        .map((zone) => ({ zone, offset: offsetOf(zone) }))
        .sort((a, b) => hours(a.offset) - hours(b.offset) || a.zone.localeCompare(b.zone)),
    };
  });
  const [chosen, setChosen] = useState(
    zones.all.some((one) => one.zone === initial) ? initial : zones.here,
  );

  return (
    <label className="grid gap-2">
      <span className="text-[0.9375rem] font-semibold text-ink">Time zone</span>

      <select
        name="timeZone"
        value={chosen}
        onChange={(event) => setChosen(event.target.value)}
        className="h-12 w-full min-w-0 appearance-none rounded-[0.875rem] bg-paper bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2016%2016%22%20fill%3D%22none%22%20stroke%3D%22%23a8a29c%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22m4%206%204%204%204-4%22/%3E%3C/svg%3E')] bg-[length:1rem] bg-[right_1rem_center] bg-no-repeat pl-4 pr-10 text-[1rem] text-ink outline-none ring-1 ring-inset ring-ink/80 transition-shadow duration-150 ease-settle focus:ring-2 focus:ring-ink"
      >
        {zones.all.map(({ zone, offset }) => (
          <option key={zone} value={zone}>
            {offset} · {zone.replace(/_/g, " ")}
          </option>
        ))}
      </select>

      <span className="text-[0.875rem] text-ink-soft">
        The start and end above are in {offsetOf(chosen)} time.
      </span>
    </label>
  );
}

/** "GMT+5:30" as 5.5, so the list runs from west to east. */
function hours(offset: string): number {
  const found = /([+-])(\d+)(?::(\d+))?/.exec(offset);

  return found === null ? 0 : (found[1] === "-" ? -1 : 1) * (Number(found[2]) + Number(found[3] ?? 0) / 60);
}
