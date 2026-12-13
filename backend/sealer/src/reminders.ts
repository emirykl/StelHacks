/**
 * Reminding a judge who has not finished, before judging closes.
 *
 * Three nudges, an hour, half an hour and five minutes out. A judge who misses
 * the window is not punished, but at an event where the AI stands in their
 * seat is filled by somebody else's reading, and at one where it does not the
 * project they skipped loses a voice. Either way they should hear about it
 * while there is still time to act, not from the results.
 *
 * The rounds run on a schedule that slips by minutes, so a nudge is due for
 * the whole stretch up to its mark rather than at the mark itself, and only the
 * closest one is sent: a judge reached first with ten minutes left gets the
 * thirty minute nudge, not all three at once.
 */

/** Minutes before the close at which a judge is reminded, furthest first. */
export const REMINDER_MINUTES = [60, 30, 5] as const;

export type ReminderMark = (typeof REMINDER_MINUTES)[number];

/** The reminder due now, or none when judging is not inside its last hour. */
export function reminderDue(nowSeconds: number, closesAt: number): ReminderMark | null {
  const left = closesAt - nowSeconds;

  if (left <= 0) {
    return null;
  }

  let due: ReminderMark | null = null;

  for (const mark of REMINDER_MINUTES) {
    if (left <= mark * 60) {
      due = mark;
    }
  }

  return due;
}

/**
 * The judges who still owe a card, with how many.
 *
 * A judge owes one card per project still in the running on the tracks they
 * were assigned. Cards are counted per team, so a resubmitted card is not
 * counted twice.
 */
export function judgesBehind(
  judges: readonly { judge: string; tracks: readonly string[] }[],
  projects: readonly { team: number; track: string }[],
  cards: readonly { judge: string; team: number }[],
): { judge: string; left: number }[] {
  return judges
    .map(({ judge, tracks }) => {
      const owed = projects.filter((project) => tracks.includes(project.track));
      const done = new Set(cards.filter((card) => card.judge === judge).map((card) => card.team));
      const left = owed.filter((project) => !done.has(project.team)).length;

      return { judge, left };
    })
    .filter((one) => one.left > 0);
}

/** What the notification says, in the judge's own count. */
export function reminderText(mark: ReminderMark, left: number): { heading: string; detail: string } {
  const when = mark === 60 ? "1 hour" : `${mark} minutes`;

  return {
    heading: `Judging closes in ${when}`,
    detail:
      left === 1
        ? "You still have 1 project to score. Unscored projects are left to the rules once judging closes."
        : `You still have ${left} projects to score. Unscored projects are left to the rules once judging closes.`,
  };
}
