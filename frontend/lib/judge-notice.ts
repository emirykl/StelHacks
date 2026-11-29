import type { Rules } from "./rules";

/**
 * Tells every judge named in a hackathon's rules that they were named, and
 * when judging runs.
 *
 * The list is read from the chain by the caller; the database function only
 * writes the notes, once per judge and hackathon, to whichever accounts have
 * those wallets linked. Safe to call as often as is convenient.
 */

const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"];

export async function tellJudges(contract: string, name: string, rules: Rules): Promise<void> {
  if (url === undefined || serviceRole === undefined || rules.judgeAddresses.length === 0) {
    return;
  }

  /* Judging starts once screening ends; an event without screening has it end
     when submissions close. */
  const opens = rules.schedule.screeningCloses || rules.schedule.submissionCloses;
  const closes = rules.schedule.judgingCloses;

  const detail =
    closes > 0
      ? `You are a judge for ${name}. Please finish scoring between ${stamp(opens)} and ${stamp(closes)}.`
      : `You are a judge for ${name}.`;

  const answer = await fetch(`${url}/rest/v1/rpc/notify_judges`, {
    method: "POST",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      addrs: rules.judgeAddresses,
      heading: "You were named a judge",
      detail,
      link: `/judge?hackathon=${contract}`,
    }),
  }).catch(() => null);

  if (answer !== null && !answer.ok) {
    console.error(`judge notifications for ${contract} failed: ${answer.status} ${await answer.text()}`);
  }
}

/* In UTC and saying so, because judges are anywhere. */
function stamp(seconds: number): string {
  return (
    new Date(seconds * 1000).toLocaleString("en-GB", {
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    }) + " UTC"
  );
}
