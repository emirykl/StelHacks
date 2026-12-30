"use server";

import { revalidatePath } from "next/cache";

import { FORMATS, JUDGING, columnsFrom, whatIsWrong, type Draft, type Standing } from "../../lib/organizing";
import { currentUser, serverClient } from "../../lib/supabase/server";
import { tellUs } from "../../lib/notify";
import { standingNow } from "../../lib/standing";
import { SITE } from "../../lib/site";
import { profileOf } from "../../lib/profile";

/**
 * Asking to run events here.
 *
 * A server action rather than a fetch, for the reason the profile save is one:
 * the client never names whose application this is. The session decides, the
 * policy in the schema checks it again, and a request that tried to apply on
 * somebody else's behalf fails at Postgres rather than here.
 */

export interface Sent {
  ok: boolean;
  message: string | null;
}

/**
 * Where the reader stands, asked for when the panel opens rather than rendered
 * into the page that holds the trigger.
 *
 * The trigger lives on the landing page and in the footer, and the footer is in
 * the layout, so reading the session to draw it would make every page in the
 * product dynamic. That is a real cost paid on every request for a panel almost
 * nobody opens. Asking once, when somebody actually opens it, keeps the pages
 * static and puts the work where the interest is.
 */
export async function myStanding(): Promise<Standing> {
  return standingNow();
}

export async function applyToOrganize(_before: Sent, form: FormData): Promise<Sent> {
  const draft: Draft = {
    organization: read(form, "organization"),
    contactEmail: read(form, "contactEmail"),
    link: read(form, "link"),
    eventName: read(form, "eventName"),
    prizeEstimate: read(form, "prizeEstimate").replace(/[,\s$]/g, ""),
    format: read(form, "format"),
    city: read(form, "city"),
    xHandle: read(form, "xHandle"),
    startsAt: read(form, "startsAt"),
    endsAt: read(form, "endsAt"),
    timeZone: read(form, "timeZone"),
    teamSize: read(form, "teamSize"),
    soloAllowed: read(form, "soloAllowed"),
    judging: read(form, "judging"),
  };

  const wrong = whatIsWrong(draft);

  if (wrong !== null) {
    return { ok: false, message: wrong };
  }

  const db = await serverClient();
  const user = await currentUser();

  if (db === null || user === null) {
    return { ok: false, message: "Your session has expired. Sign in again." };
  }

  const columns = columnsFrom(draft, user.id);

  let { error } = await db.from("organizer_applications").insert(columns);

  /* Sent again without the format when the database is a migration behind.
     The answer still reaches us in the mail below; losing the application
     over a column would lose the thing that matters. */
  if (
    error !== null &&
    /permission denied|format|city|x_handle|starts_on|ends_on|team_size|solo_allowed|judging/.test(
      error.message,
    )
  ) {
    const {
      format: _format,
      city: _city,
      x_handle: _x,
      starts_on: _starts,
      ends_on: _ends,
      team_size: _team,
      solo_allowed: _solo,
      judging: _judging,
      ...rest
    } = columns;
    ({ error } = await db.from("organizer_applications").insert(rest));
  }

  /* The number of hackers is no longer asked, and until the migration that
     makes the column optional has run the table still insists on one. Nothing
     reads it any more, so the smallest number it accepts stands in. */
  if (error !== null && /participants_estimate/.test(error.message)) {
    ({ error } = await db.from("organizer_applications").insert({ ...columns, participants_estimate: 1 }));
  }

  if (error !== null) {
    /* The one failure worth naming, because it is the only one the person can
       do anything about: the partial unique index refusing a second open
       request from the same account. */
    return {
      ok: false,
      message: /duplicate key|unique/i.test(error.message)
        ? "You already have an application waiting. We will write back to it."
        : error.message,
    };
  }

  /* Awaited rather than left running. A server action's process can be torn
     down the moment it returns, so a floating promise here is a notification
     that arrives on a fast machine and not on a slow one. It cannot fail the
     application either way: `tellUs` swallows everything. */
  const profile = await profileOf(db, user.id);

  await tellUs({
    subject: `Organizer application: ${draft.organization}`,
    body: [
      `${draft.organization} <${draft.contactEmail}>`,
      draft.link.length === 0 ? null : `Website: ${draft.link}`,
      columns.x_handle === null ? null : `X: https://x.com/${columns.x_handle}`,
      "",
      `Event: ${draft.eventName}`,
      `Format: ${FORMATS.find((one) => one.id === draft.format)?.label ?? draft.format}${
        draft.format === "online" || draft.city.length === 0 ? "" : `, ${draft.city}`
      }`,
      `When: ${columns.event_window}`,
      `Team size: up to ${columns.team_size}${columns.solo_allowed ? ", solo allowed" : ", no solo"}`,
      `Winners picked by: ${JUDGING.find((one) => one.id === draft.judging)?.label ?? draft.judging}`,
      `Prize: $${draft.prizeEstimate}`,
      "",
      `Account: ${profile?.username === undefined ? user.email ?? user.id : `${SITE}/u/${profile.username}`}`,
      "",
      `Review it: ${SITE}/admin/organizers`,
    ]
      .filter((line) => line !== null)
      .join("\n"),
  });

  /* The whole tree, because the create page and the account menu both change
     shape once there is an application to talk about. */
  revalidatePath("/", "layout");

  return { ok: true, message: null };
}

function read(form: FormData, field: string): string {
  const value = form.get(field);

  return typeof value === "string" ? value.trim() : "";
}
