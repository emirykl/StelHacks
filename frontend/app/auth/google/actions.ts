"use server";

import { landingFor } from "../../../lib/landing";
import { serverClient } from "../../../lib/supabase/server";

/**
 * Trades Google's signed token for a session, and says where to go next.
 *
 * On the server, so the session lands in cookies the way every other way in
 * writes it. Supabase checks the signature, the audience and the nonce; a token
 * made for another site is refused there. Null means it was refused.
 */
export async function enterWithGoogle(token: string, nonce: string, next: string): Promise<string | null> {
  const db = await serverClient();

  if (db === null) {
    return null;
  }

  const { error } = await db.auth.signInWithIdToken({ provider: "google", token, nonce });

  return error === null ? landingFor(db, next) : null;
}
