import { NextResponse } from "next/server";

import { canWrite } from "../../../lib/authority";
import { letter } from "../../../lib/letter";
import { tellEach } from "../../../lib/notify";
import { isDecided, picksOf } from "../../../lib/picks";
import { rulesFor } from "../../../lib/rules";
import { phaseOf } from "../../../lib/running";
import { read, tellOnce } from "../../../lib/service-db";
import { SITE } from "../../../lib/site";
import { entriesOf } from "../../../lib/submissions";
import { noticesDue, resultsNotice, type Notice } from "../../../lib/winner-notices";
import { namesOf } from "../../../lib/judge-names";

/**
 * Sends the judges of a hackathon whatever they are due to hear, and everybody
 * who took part the news that the results are out.
 *
 * Asked by the judges' panel after somebody signs, and by the collection
 * service every few minutes. It takes no account and trusts nothing it is told:
 * the contract says what happened, the database says who has already heard, and
 * a stranger calling it sends nothing that was not about to be sent.
 */

export const dynamic = "force-dynamic";

const JUDGING = 4;

/** Results final, prizes going out, finished. */
const ANNOUNCED = [6, 7, 8];

/** As many rows as the database hands over at once. */
const PAGE = 1000;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { contract?: unknown } | null;
  const contract = String(body?.contract ?? "");

  if (!/^C[A-Z2-7]{55}$/.test(contract) || !canWrite()) {
    return NextResponse.json({ error: "unknown hackathon" }, { status: 400 });
  }

  const [listed, phase] = await Promise.all([
    read(`hackathons?contract_id=eq.${contract}&select=name,slug`),
    phaseOf(contract),
  ]);

  if (listed.length === 0 || phase === null || ![JUDGING, ...ANNOUNCED].includes(phase)) {
    return NextResponse.json({ sent: 0 });
  }

  const [rules, entries] = await Promise.all([rulesFor(contract), entriesOf(contract, false)]);

  if (rules === null) {
    return NextResponse.json({ error: "the rules could not be read" }, { status: 502 });
  }

  const tracks = rules.tracks
    .map((track) => track.id)
    .filter((track) => entries.some((entry) => !entry.invalid && entry.track === track));
  const picks = await picksOf(contract, rules.bench, tracks);

  /* An older contract ranks by score and has no lists to ask about. */
  if (picks === null || tracks.length === 0) {
    return NextResponse.json({ sent: 0 });
  }

  if (phase !== JUDGING) {
    /* Also what keeps a failed read from writing to the participants of a
       hackathon that ended before any of this existed. */
    if (!tracks.every((track) => isDecided(picks[track]))) {
      return NextResponse.json({ sent: 0 });
    }

    const people = await participantsOf(contract);
    const sent = await deliver(resultsNotice(contract, String(listed[0]!["name"]), people), {
      path: `/hackathons/${String(listed[0]!["slug"])}?tab=results`,
      greeting: "Dear Participant,",
      hackathon: String(listed[0]!["name"]),
      about: "Results",
    });

    return NextResponse.json({ sent });
  }

  const names = await namesOf(rules.judgeAddresses);
  const hackathon = String(listed[0]!["name"]);
  const due = noticesDue({
    contract,
    hackathon,
    now: Math.floor(Date.now() / 1000),
    closes: rules.schedule.judgingCloses,
    aiStandsIn: rules.aiStandsIn,
    bench: rules.bench,
    tracks,
    picks,
    nameOf: (judge) => names.get(judge) ?? "A judge",
  });

  let sent = 0;

  for (const notice of due) {
    sent += await deliver(notice, {
      path: `/judge/${contract}`,
      greeting: "Dear Judge,",
      hackathon,
      about: "Judging panel",
    });
  }

  return NextResponse.json({ sent });
}

/** The bell for everybody who has not had this one, and the letter if it has one. */
async function deliver(
  notice: Notice,
  { path, greeting, hackathon, about }: { path: string; greeting: string; hackathon: string; about: string },
): Promise<number> {
  const emails = notice.to.length === 0 ? [] : await tellOnce(notice, path);

  if (notice.letter !== undefined && emails.length > 0) {
    await tellEach(emails, {
      subject: notice.heading.includes(hackathon) ? notice.heading : `${notice.heading} (${hackathon})`,
      body: [greeting, "", notice.detail, "", `${SITE}${path}`, "", "Kind regards,", "The StelHacks Team"].join("\n"),
      html: letter({
        title: notice.heading,
        greeting,
        opening: notice.detail,
        card: { name: hackathon, detail: about },
        after: [],
        button: { label: notice.letter, href: `${SITE}${path}` },
      }),
    });
  }

  return emails.length;
}

/** Everybody admitted to the hackathon, by wallet. */
async function participantsOf(contract: string): Promise<string[]> {
  const people: string[] = [];

  for (;;) {
    const page = await read(
      `participants?contract_id=eq.${contract}&select=address&order=address&limit=${PAGE}&offset=${people.length}`,
    );

    people.push(...page.map((row) => String(row["address"])));

    if (page.length < PAGE) {
      return people;
    }
  }
}
