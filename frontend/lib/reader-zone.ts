import { currentUser, serverClient } from "./supabase/server";
import { profileOf } from "./profile";
import { zoneOf } from "./time-zone";

/**
 * The zone the signed-in reader's profile puts them in, or null for UTC.
 *
 * Server side, so the timeline arrives already in the reader's clock rather
 * than flashing UTC and then changing. Somebody signed out, or with no country
 * on their profile, reads UTC, which is what every deadline was printed in
 * before.
 */
export async function readerZone(): Promise<string | null> {
  const user = await currentUser().catch(() => null);

  if (user === null) {
    return null;
  }

  const db = await serverClient();
  const profile = db === null ? null : await profileOf(db, user.id).catch(() => null);

  return zoneOf(profile?.country ?? null);
}
