import type { SupabaseClient } from "@supabase/supabase-js";

import { isUnclaimed, profileOf } from "./profile";

/**
 * Where somebody goes the moment they are signed in.
 *
 * Shared by every way in, so the emailed link and the Google one cannot come to
 * disagree about it.
 *
 * `next` arrives in a URL anybody can write. Without the check here a link
 * could carry `next=https://somewhere.else` and bounce a freshly signed in
 * person straight off the site, which is how a convincing phishing page gets
 * its first visitor. Only a path on this site is allowed.
 */
export async function landingFor(db: SupabaseClient, next: string): Promise<string> {
  const destination = /^\/(?![/\\])/.test(next) ? next : "/account";

  /* "/account" is only the default. Somebody who already set their profile up
     has nothing to do there, so they go to the hackathons instead. */
  if (destination === "/account") {
    const { data } = await db.auth.getUser();
    const profile = data.user === null ? null : await profileOf(db, data.user.id);

    if (profile !== null && !isUnclaimed(profile)) {
      return "/hackathons";
    }
  }

  return destination;
}
