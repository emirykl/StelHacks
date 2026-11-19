"use client";

import { useState } from "react";

import { Button } from "../components/primitives";
import { Icon } from "../components/account-menu";
import { useWallet } from "../components/wallet-context";
import { unlinkWallet } from "../../lib/link";

/**
 * The wallet on this account, in one row.
 *
 * Connecting a wallet while signed in links it: the provider asks for the one
 * signature as part of connecting, so there is no second step to find here.
 * What is left is which address it is, and the two things somebody does with
 * it: change it, or let it go.
 *
 * One wallet belongs to one account. A wallet another account has linked is
 * refused by the provider and by the server, and the only way to move one is
 * for the account holding it to unlink it first.
 */
export function WalletLink() {
  const { wallet, known, taken, linked, link, connect, disconnect } = useWallet();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  if (!known) {
    return null;
  }

  async function unlink() {
    if (wallet === null) {
      return;
    }

    setBusy(true);
    setFailed(null);

    const released = await unlinkWallet(wallet.address);

    setBusy(false);

    if (!released) {
      setFailed("The wallet could not be unlinked. Try again.");

      return;
    }

    await disconnect();
  }

  async function prove() {
    setBusy(true);
    setFailed(null);
    await link();
    setBusy(false);
  }

  async function copy() {
    if (wallet === null) {
      return;
    }

    await navigator.clipboard.writeText(wallet.address).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  if (wallet === null) {
    return (
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-[1rem] text-ink-soft">No wallet connected.</p>

          <Button onClick={() => void connect()}>Connect wallet</Button>
        </div>

        {taken !== null && (
          <p className="text-[0.875rem] text-danger">
            That address is linked to another account. Please use a different address.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[0.75rem] bg-paper-sunk">
          <Icon id={wallet.id} name={wallet.wallet} />
        </span>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => void copy()}
            title="Copy address"
            className="tabular block max-w-full truncate text-left text-[0.9375rem] text-ink transition-colors duration-150 ease-settle hover:text-ink-soft"
          >
            {copied ? "Address copied" : wallet.address}
          </button>

          <p className="mt-0.5 flex items-center gap-1.5 text-[0.8125rem] text-ink-soft">
            {linked === true && <span aria-hidden className="size-1.5 rounded-full bg-verified" />}
            {wallet.wallet === "Freighter" ? "Varial" : wallet.wallet}
            {linked === true ? " · Linked" : linked === false ? " · Not linked" : ""}
          </p>
        </div>

        <div className="flex items-center gap-1">
          {linked === false && (
            <Button size="sm" disabled={busy} onClick={() => void prove()}>
              {busy ? "Waiting for signature" : "Link"}
            </Button>
          )}

          <Button size="sm" intent="ghost" disabled={busy} onClick={() => void connect()}>
            Change
          </Button>

          {linked === true ? (
            <Button size="sm" intent="ghost" disabled={busy} onClick={() => void unlink()} className="text-danger! hover:bg-danger/10!">
              Unlink
            </Button>
          ) : (
            <Button size="sm" intent="ghost" disabled={busy} onClick={() => void disconnect()}>
              Disconnect
            </Button>
          )}
        </div>
      </div>

      {failed !== null && <p className="text-[0.875rem] text-danger">{failed}</p>}
    </div>
  );
}
