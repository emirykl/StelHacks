import { NextResponse } from "next/server";

import { canWrite } from "../../../lib/authority";
import { letter } from "../../../lib/letter";
import { tellThem } from "../../../lib/notify";
import { picksOf } from "../../../lib/picks";
import { rulesFor } from "../../../lib/rules";
import { phaseOf } from "../../../lib/running";
import { read, tellOnce } from "../../../lib/service-db";
import { SITE } from "../../../lib/site";
import { entriesOf } from "../../../lib/submissions";
import { noticesDue } from "../../../lib/winner-notices";
import { namesOf } from "../../../lib/judge-names";

/**
 * Sends the judges of a hackathon whatever they are due to hear.
 *
 * Asked by the judges' panel after somebody signs, and by the collection
 * service every few minutes. It takes no account and trusts nothing it is told:
 * the contract says what happened, the database says who has already heard, and
 * a stranger calling it sends nothing that was not about to be sent.
 */

export const dynamic = "force-dynamic";

const JUDGING = 4;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { contract?: unknown } | null;
  const contract = String(body?.contract ?? "");

  if (!/^C[A-Z2-7]{55}$/.test(contract) || !canWrite()) {
    return NextResponse.json({ error: "unknown hackathon" }, { status: 400 });
  }

  const [listed, phase] = await Promise.all([
    read(`hackathons?contract_id=eq.${contract}&select=name`),
    phaseOf(contract),
  ]);

  if (listed.length === 0 || phase !== JUDGING) {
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
  if (picks === null) {
    return NextResponse.json({ sent: 0 });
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
    const path = `/judge/${contract}`;
    const emails = await tellOnce(notice, path);

    sent += emails.length;

    if (notice.letter === undefined) {
      continue;
    }

    const mail = {
      subject: `${notice.heading} (${hackathon})`,
      body: ["Dear Judge,", "", notice.detail, "", `${SITE}${path}`, "", "Kind regards,", "The StelHacks Team"].join("\n"),
      html: letter({
        title: notice.heading,
        greeting: "Dear Judge,",
        opening: notice.detail,
        card: { name: hackathon, detail: "Judging panel" },
        after: [],
        button: { label: notice.letter, href: `${SITE}${path}` },
      }),
    };

    await Promise.all(emails.map((email) => tellThem(email, mail)));
  }

  return NextResponse.json({ sent });
}
