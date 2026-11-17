"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "../components/primitives";
import { Modal } from "../components/modal";
import { useWallet } from "../components/wallet-context";
import { browserClient } from "../../lib/supabase/client";
import { deleteAccount } from "./actions";

/**
 * The one control on the page that cannot be undone, behind a second question
 * that says exactly what will be lost.
 */
export function DeleteAccount() {
  const router = useRouter();
  const { disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setFailed(null);

    const outcome = await deleteAccount();

    if (!outcome.ok) {
      setBusy(false);
      setFailed(outcome.message);

      return;
    }

    /* The user is gone on the server; the cookies and the wallet in this
       browser still think otherwise until they are cleared too. */
    await disconnect();
    await browserClient()?.auth.signOut();

    router.push("/");
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[32rem] text-[0.9375rem] leading-relaxed text-ink-soft">
          Permanently delete your account, your profile and your linked wallet.
        </p>

        <Button intent="danger" onClick={() => setOpen(true)}>
          Delete account
        </Button>
      </div>

      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Delete account">
        <div className="grid gap-5">
          <h2 className="pr-8 text-[1.375rem]">Delete your account?</h2>

          <p className="text-[1rem] leading-relaxed text-ink-soft">
            If you continue, your account will be deleted permanently. Your profile,
            username and wallet link will be removed and cannot be recovered.
            Entries already recorded on Stellar stay on chain, but will no longer
            show your name.
          </p>

          {failed !== null && <p className="text-[0.875rem] text-danger">{failed}</p>}

          <div className="flex flex-wrap justify-end gap-2">
            <Button intent="quiet" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>

            <Button intent="danger" disabled={busy} onClick={() => void confirm()}>
              {busy ? "Deleting" : "Yes, delete my account"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
