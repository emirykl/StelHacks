"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "../components/primitives";
import { Icon } from "../components/account-menu";
import { useWallet } from "../components/wallet-context";
import { linkWallet, ownerOf, unlinkWallet } from "../../lib/link";

/**
 * The wallet linked to this account, and the two things somebody does with it:
 * change it, or let it go.
 *
 * Plain words rather than a sentence about ownership. What a person wants to
 * read here is which address is theirs, and the buttons beside it say what can
 * be done about it.
 *
 * One wallet belongs to one account. A wallet another account has linked is
 * refused here and by the server, and the only way to move one is for the
 * account holding it to unlink it first.
 */

type Standing = "reading" | "mine" | "free";

export function WalletLink() {
  const { wallet, known, taken, connect, disconnect } = useWallet();
  const [standing, setStanding] = useState<Standing>("reading");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const address = wallet?.address ?? null;

  /* Whether it is somebody else's is the provider's job: it lets such a wallet
     go before it ever reaches this card. So here the only question left is
     whether it is linked yet. */
  const reread = useCallback(async () => {
    if (address === null) {
      setStanding("free");

      return;
    }

    setStanding((await ownerOf(address)) === null ? "free" : "mine");
  }, [address]);

  useEffect(() => {
    setFailed(null);
    void reread();
  }, [reread]);

  async function link() {
    if (address === null) {
      return;
    }

    setBusy(true);
    setFailed(null);

    const outcome = await linkWallet(address);

    setBusy(false);

    if (outcome === "linked") {
      await reread();

      return;
    }

    if (outcome === "taken") {
      await disconnect();
    }

    setFailed(
      outcome === "taken"
        ? "This wallet is linked to another account. Please use a different wallet."
        : outcome === "refused"
          ? "The wallet did not sign, so nothing was linked."
          : outcome === "signed-out"
            ? "Sign in again, then try once more."
            : "Linking did not go through. Try again.",
    );
  }

  async function unlink() {
    if (address === null) {
      return;
    }

    setBusy(true);
    setFailed(null);

    const released = await unlinkWallet(address);

    setBusy(false);

    if (!released) {
      setFailed("The wallet could not be unlinked. Try again.");

      return;
    }

    await disconnect();
  }

  async function copy() {
    if (address === null) {
      return;
    }

    await navigator.clipboard.writeText(address).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  if (!known) {
    return null;
  }

  if (wallet === null || address === null) {
    return (
      <div className="grid gap-4">
        {taken !== null && (
          <p className="rounded-[0.75rem] bg-danger/10 px-4 py-3 text-[0.9375rem] text-danger">
            That wallet is linked to another account. Please use a different wallet.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-[1rem] text-ink-soft">No wallet linked yet.</p>

          <Button onClick={() => void connect()}>Connect wallet</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-4 rounded-[0.875rem] bg-paper-sunk p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-[0.625rem] bg-paper ring-1 ring-inset ring-rule">
          <Icon id={wallet.id} name={wallet.wallet} />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-[0.8125rem] text-ink-soft">
            {standing === "mine" ? "Linked wallet" : "Connected wallet"} ·{" "}
            {wallet.wallet === "Freighter" ? "Varial" : wallet.wallet}
          </p>

          <button
            type="button"
            onClick={() => void copy()}
            title="Copy address"
            className="tabular mt-0.5 block max-w-full truncate text-left text-[0.9375rem] text-ink transition-colors duration-150 ease-settle hover:text-ink-soft"
          >
            {copied ? "Address copied" : address}
          </button>
        </div>

        {standing !== "reading" && (
          <span
            className={`label rounded-full px-2.5 py-1 text-[0.75rem] ${
              standing === "mine"
                ? "bg-verified/15 text-verified"
                : "bg-signal/20 text-signal-ink"
            }`}
          >
            {standing === "mine" ? "Linked" : "Not linked"}
          </span>
        )}
      </div>

      {standing === "free" && (
        <p className="text-[0.9375rem] leading-relaxed text-ink-soft">
          Link it to your account so hackathons show your name instead of the address.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {standing === "free" && (
          <Button disabled={busy} onClick={() => void link()}>
            {busy ? "Waiting for signature" : "Link to my account"}
          </Button>
        )}

        <Button intent="quiet" disabled={busy} onClick={() => void connect()}>
          Change wallet
        </Button>

        {standing === "mine" ? (
          <Button intent="danger" disabled={busy} onClick={() => void unlink()}>
            Unlink wallet
          </Button>
        ) : (
          <Button intent="ghost" disabled={busy} onClick={() => void disconnect()}>
            Disconnect
          </Button>
        )}
      </div>

      {failed !== null && <p className="text-[0.875rem] text-danger">{failed}</p>}
    </div>
  );
}
