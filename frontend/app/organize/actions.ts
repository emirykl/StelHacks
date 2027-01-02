"use server";

import { revalidatePath } from "next/cache";

import { columnsFrom, gapsAbout, type About } from "../../lib/organizing";
import { gapsIn, readPlan } from "../../lib/plan";
import { currentUser, serverClient } from "../../lib/supabase/server";
import { tellUs } from "../../lib/notify";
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

export async function applyToOrganize(who: About, filled: unknown): Promise<Sent> {
  const about: About = {
    organization: String(who.organization ?? ""),
    contactEmail: String(who.contactEmail ?? ""),
    link: String(who.link ?? ""),
    xHandle: String(who.xHandle ?? ""),
  };
  const plan = readPlan(filled);

  if (plan === null) {
    return { ok: false, message: "The application could not be read. Reload the page and try again." };
  }

  /* The form says all of this while it is filled in. Asked again because what
     is approved is created as it stands, and a plan the contract refuses would
     be found out only after the approval. */
  const missing = [...gapsAbout(about), ...gapsIn(plan, Math.floor(Date.now() / 1000)).map((gap) => gap.what)];

  if (missing.length > 0) {
    return { ok: false, message: `Still missing: ${missing.join(", ")}` };
  }

  const db = await serverClient();
  const user = await currentUser();

  if (db === null || user === null) {
    return { ok: false, message: "Your session has expired. Sign in again." };
  }

  const columns = columnsFrom(about, plan, user.id);
  const { error } = await db.from("organizer_applications").insert(columns);

  if (error !== null) {
    console.error(`application not saved: ${error.message}`);

    /* The one failure worth naming, because it is the only one the person can
       do anything about: the partial unique index refusing a second open
       request from the same account. */
    return {
      ok: false,
      message: /duplicate key|unique/i.test(error.message)
        ? "You already have an application waiting. We will write back to it."
        : "The application could not be saved. Nothing you typed is lost, please try again in a moment.",
    };
  }

  /* Awaited rather than left running. A server action's process can be torn
     down the moment it returns, so a floating promise here is a notification
     that arrives on a fast machine and not on a slow one. It cannot fail the
     application either way: `tellUs` swallows everything. */
  const profile = await profileOf(db, user.id);

  await tellUs({
    subject: `Organizer application: ${columns.organization}`,
    body: [
      `${columns.organization} <${columns.contact_email}>`,
      columns.link === null ? null : `Website: ${columns.link}`,
      columns.x_handle === null ? null : `X: https://x.com/${columns.x_handle}`,
      "",
      `Event: ${columns.event_name}`,
      `When: ${columns.event_window}`,
      `Prize: $${columns.prize_estimate}`,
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
