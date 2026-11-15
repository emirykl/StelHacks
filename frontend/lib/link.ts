/**
 * Tying the connected wallet to the signed in account, from the browser.
 *
 * `wallet_links` is the only join between the two halves of somebody's
 * identity: the contract knows an address and our database knows a person, and
 * every surface that puts a name beside an application, a team or a submission
 * reads this table to get from one to the other. Without a row there, somebody
 * who signed in, connected their wallet and entered a hackathon still shows up
 * to the organizer as "Unnamed builder" beside their own address.
 *
 * The proof is two calls and neither can be skipped: a GET asks the server for
 * a nonce bound to this account and this address, and a POST answers it with a
 * signature. A signature over a message the browser chose would prove only that
 * somebody can sign their own words.
 *
 * It lives apart from `lib/wallet.ts` on purpose. That file connects and signs
 * and writes nothing; this one asks the server to write something down.
 */

import { browserClient } from "./supabase/client";
import { proveAddressHex } from "./wallet";

export type Linked =
  /** Written, or already there. The name will appear from here on. */
  | "linked"
  /** Nobody is signed in, so there is no account to link it to. */
  | "signed-out"
  /** The wallet said no, which is a decision rather than a fault. */
  | "refused"
  /** Another account already proved this address. One wallet, one account. */
  | "taken"
  /** Anything else: the server, the network, a wallet without message signing. */
  | "failed";

/**
 * Which account has proved this address, or null when none has.
 *
 * Whose it is matters, not only whether there is a row: a wallet linked to a
 * different account must not be treated as this one's just because the browser
 * still remembers connecting it. The row is public, so the visitor's own key
 * can ask.
 */
export async function ownerOf(address: string): Promise<string | null> {
  const db = browserClient();

  if (db === null) {
    return null;
  }

  const { data } = await db
    .from("wallet_links")
    .select("profile_id")
    .eq("address", address)
    .maybeSingle();

  return typeof data?.profile_id === "string" ? data.profile_id : null;
}

/** Release this account's claim on an address, so another account may prove it. */
export async function unlinkWallet(address: string): Promise<boolean> {
  try {
    const answer = await fetch(`/api/wallet?address=${address}`, { method: "DELETE" });

    return answer.ok;
  } catch {
    return false;
  }
}

/** Ask for a challenge, sign it, hand it back. One wallet prompt, no fee. */
export async function linkWallet(address: string): Promise<Linked> {
  try {
    const asked = await fetch(`/api/wallet?address=${address}`);
    const issued = (await asked.json()) as { message?: string; error?: string };

    if (asked.status === 401) {
      return "signed-out";
    }

    if (asked.status === 409) {
      return "taken";
    }

    if (!asked.ok || issued.message === undefined) {
      return "failed";
    }

    let signature: string;

    try {
      signature = await proveAddressHex(address, issued.message);
    } catch {
      /* Declining is not a failure to report as one. Somebody who would rather
         stay an address is allowed to, and everything they did on chain stands
         whether or not their name is beside it. */
      return "refused";
    }

    const answered = await fetch("/api/wallet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address, signature }),
    });

    if (answered.status === 409) {
      return "taken";
    }

    return answered.ok ? "linked" : "failed";
  } catch {
    return "failed";
  }
}
