import { SITE } from "./site";

/**
 * Signing in with Google at our own address.
 *
 * Google's account chooser names the host it will send somebody back to. Going
 * through Supabase that host is `<project>.supabase.co`, which nobody signing
 * in to StelHacks has heard of. Asking Google directly and coming back to
 * `/auth/google` makes it say stelhacks.xyz, and the signed token Google hands
 * over is exchanged with Supabase for the same session as before.
 *
 * Used only where it can work: on the site's own domain, and once the client id
 * is configured, which is done after Google's console lists our address. Any
 * other deployment keeps the Supabase route.
 */

const CLIENT = process.env["NEXT_PUBLIC_GOOGLE_CLIENT_ID"] ?? "";

const KEPT = "stelhacks:google";

export function ownGoogle(): boolean {
  return CLIENT.length > 0 && window.location.origin === SITE;
}

interface Attempt {
  state: string;
  nonce: string;
  next: string;
}

/** Sends the browser to Google, remembering what the answer has to match. */
export async function goToGoogle(next: string): Promise<void> {
  const attempt: Attempt = { state: random(), nonce: random(), next };

  window.sessionStorage.setItem(KEPT, JSON.stringify(attempt));

  const asked = new URLSearchParams({
    client_id: CLIENT,
    redirect_uri: `${SITE}/auth/google`,
    response_type: "id_token",
    scope: "openid email profile",
    state: attempt.state,
    /* Google is given the digest and Supabase the original, so a token lifted
       from the address bar is no use without what stayed in this browser. */
    nonce: await digest(attempt.nonce),
  });

  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${asked}`);
}

/** What came back, or null when it is not the answer to this browser's question. */
export function backFromGoogle(): { token: string; nonce: string; next: string } | null {
  const said = new URLSearchParams(window.location.hash.slice(1));
  const token = said.get("id_token");
  const kept = window.sessionStorage.getItem(KEPT);

  window.sessionStorage.removeItem(KEPT);

  /* The token is a credential, so it does not stay in the history. */
  window.history.replaceState(null, "", window.location.pathname);

  if (token === null || kept === null) {
    return null;
  }

  const attempt = JSON.parse(kept) as Attempt;

  return said.get("state") === attempt.state
    ? { token, nonce: attempt.nonce, next: attempt.next }
    : null;
}

function random(): string {
  return hex(window.crypto.getRandomValues(new Uint8Array(32)));
}

async function digest(value: string): Promise<string> {
  return hex(new Uint8Array(await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value).slice())));
}

function hex(bytes: Uint8Array<ArrayBuffer>): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
