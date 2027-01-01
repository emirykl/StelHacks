import { isDecided, type Pick } from "./picks";
import { titleOf } from "./words";

/**
 * What the people of one hackathon are due to hear, worked out from the chain.
 *
 * Pure, so who is told what can be tested without a network. Every notice names
 * the event it is about in `once`, and the database sends each of those to a
 * person a single time, so this may be asked every few minutes.
 */

export interface Notice {
  once: string;
  /** Wallets. */
  to: string[];
  heading: string;
  detail: string;
  /** What the button in the letter says. Absent when it is only worth a bell. */
  letter?: string;
}

/** Minutes before the close at which judges are reminded, furthest first. */
const MARKS = [
  { minutes: 24 * 60, words: "24 hours", letter: true },
  { minutes: 60, words: "1 hour", letter: true },
  { minutes: 30, words: "30 minutes", letter: false },
  { minutes: 5, words: "5 minutes", letter: false },
] as const;

export function noticesDue({
  contract,
  hackathon,
  now,
  closes,
  aiStandsIn,
  bench,
  tracks,
  picks,
  nameOf,
}: {
  contract: string;
  hackathon: string;
  /** Seconds. */
  now: number;
  closes: number;
  aiStandsIn: boolean;
  bench: readonly { judge: string; tracks: string[] }[];
  /** The tracks that have projects. One without has nobody to choose. */
  tracks: readonly string[];
  picks: Record<string, Pick>;
  nameOf: (judge: string) => string;
}): Notice[] {
  const due: Notice[] = [];
  const judgesOf = (track: string) => bench.filter((one) => one.tracks.includes(track)).map((one) => one.judge);
  const otherwise = aiStandsIn ? " If no winners are chosen in time, the results given by the AI review will apply." : "";

  for (const track of tracks) {
    const pick = picks[track];

    if (pick?.status === "open") {
      due.push({
        once: `winners:${contract}:${track}:${pick.round}`,
        to: judgesOf(track).filter((judge) => !pick.answered.includes(judge)),
        heading: "Do you agree with these winners?",
        detail: `${pick.proposedBy === null ? "A judge" : nameOf(pick.proposedBy)} has selected the projects to be rewarded in the ${titleOf(track)} track of ${hackathon}. Please accept or refuse the list.`,
        letter: "Review the winners",
      });
    }

    if (pick?.status === "refused") {
      due.push({
        once: `again:${contract}:${track}:${pick.round}`,
        to: judgesOf(track),
        heading: "Please select the winners again",
        detail: `The last list of winners for the ${titleOf(track)} track of ${hackathon} was not accepted. Please select the winners again.${otherwise}`,
        letter: "Select the winners",
      });
    }
  }

  const left = closes - now;
  const mark = MARKS.findLast((one) => left <= one.minutes * 60);
  const open = tracks.filter((track) => !isDecided(picks[track]));

  if (left > 0 && mark !== undefined && open.length > 0) {
    due.push({
      once: `closing:${contract}:${mark.minutes}`,
      to: [...new Set(open.flatMap(judgesOf))],
      heading: `Judging closes in ${mark.words}`,
      detail: `The winners of ${hackathon} have not been decided yet (${open.map(titleOf).join(", ")}). Please select the winners before judging closes.${otherwise}`,
      ...(mark.letter ? { letter: "Select the winners" } : {}),
    });
  }

  /* Done before the date. Said once, because the page then goes quiet for days
     and a judge would otherwise wonder whether anything else is wanted. */
  if (left > 0 && tracks.length > 0 && open.length === 0) {
    due.push({
      once: `decided:${contract}`,
      to: [...new Set(tracks.flatMap(judgesOf))],
      heading: "Judging is complete",
      detail: `The winners of every track of ${hackathon} have been decided. The hackathon ends on ${dateOf(closes)}. The winners will be announced and the prizes will be sent to them on that date. Nothing else is needed from you.`,
      letter: "Open the judging panel",
    });
  }

  return due.filter((notice) => notice.to.length > 0);
}

/** What everybody who took part hears once the winners are final. */
export function resultsNotice(contract: string, hackathon: string, people: readonly string[]): Notice {
  return {
    once: `results:${contract}`,
    to: [...new Set(people)],
    heading: `The results of ${hackathon} are announced`,
    detail: `The winners of ${hackathon} have been announced. Thank you for taking part. You can see the winners of every track on the results page.`,
    letter: "See the results",
  };
}

/** Written out with its zone, because a letter cannot know the reader's clock. */
function dateOf(seconds: number): string {
  const date = new Date(seconds * 1000).toLocaleString("en-GB", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  });

  return `${date} GMT`;
}
