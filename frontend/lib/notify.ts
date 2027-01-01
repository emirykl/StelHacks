/**
 * Telling us something happened.
 *
 * There is a review screen for organizer applications and it is where the
 * decisions are made, so this is not the record of anything: it is the nudge
 * that stops the screen from being somewhere somebody has to remember to look.
 * That distinction decides everything else in this file. Nothing here is allowed
 * to fail an action, because an application that landed in the database is an
 * application whether or not a mail server was reachable, and refusing it over a
 * notification would lose the thing that matters to save the thing that does
 * not.
 *
 * Resend, because it is one HTTP call with one key and no SDK, and because the
 * alternative for a product with a single recipient is a mail server nobody is
 * going to run. Unset key means unset feature: a deployment without one still
 * takes applications and still reviews them, it just does not get told.
 */

const endpoint = "https://api.resend.com/emails";

/** The most letters Resend takes in one call. */
const BATCH = 100;

interface Note {
  subject: string;
  /** Plain text, always sent, and all a note to ourselves needs. */
  body: string;
  /** The same words laid out, for a letter to somebody outside the team. */
  html?: string;
}

export async function tellUs(note: Note): Promise<void> {
  await send(process.env["APPLICATIONS_EMAIL"], note);
}

/**
 * Writing to somebody outside the team, such as an applicant hearing back.
 *
 * Needs `APPLICATIONS_FROM` on a domain verified in Resend. The shared test
 * sender only reaches the account owner, so without it this is refused and
 * the refusal is logged; the on-site notification still reaches them.
 */
export async function tellThem(to: string, note: Note): Promise<void> {
  await send(to, note);
}

/**
 * The same letter to many people, each addressed alone.
 *
 * In batches, because one call per person runs into Resend's limit on calls a
 * second after the first handful, and the rest would never hear.
 */
export async function tellEach(people: readonly string[], note: Note): Promise<void> {
  for (let at = 0; at < people.length; at += BATCH) {
    await send(people.slice(at, at + BATCH), note);
  }
}

async function send(to: string | readonly string[] | undefined, { subject, body, html }: Note): Promise<void> {
  const key = process.env["RESEND_API_KEY"];

  if (key === undefined || to === undefined) {
    console.error(`Not mailed, RESEND_API_KEY or the recipient is unset: ${subject}`);
    return;
  }

  /* Resend's shared sender, which only delivers to the address that owns the
     Resend account. That is exactly the shape of this feature, so it is the
     default rather than something to configure before anything works. A
     deployment with its own verified domain overrides it. */
  const from = process.env["APPLICATIONS_FROM"] ?? "StelHacks <onboarding@resend.dev>";

  const one = { from, subject, text: body, ...(html === undefined ? {} : { html }) };
  const many = typeof to !== "string";

  try {
    const answer = await fetch(many ? `${endpoint}/batch` : endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(many ? to.map((person) => ({ ...one, to: person })) : { ...one, to }),
    });

    /* Logged rather than thrown. The application is already saved, but a
       refused mail is the one failure nobody would otherwise ever see: the
       shared sender refuses any recipient other than the Resend account's
       owner, and that refusal is a 403 that used to vanish here. */
    if (!answer.ok) {
      console.error(`Resend refused "${subject}": ${answer.status} ${await answer.text()}`);
    }
  } catch (error) {
    console.error(`Resend unreachable for "${subject}":`, error);
    /* Swallowed on purpose. See the note at the top: the caller has already
       done the thing that mattered and this was the postscript. */
  }
}
