"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  connect as openPicker,
  disconnect as forget,
  ours,
  restore,
  walletNetwork,
  watch,
  type Connection,
} from "../../lib/wallet";
import { linkWallet, ownerOf } from "../../lib/link";
import { useToast } from "./toast";

/**
 * One answer to "which wallet is connected", for the whole site.
 *
 * The header and the account page both need it, and they are on opposite sides
 * of the layout, so it cannot live inside either. Keeping two copies would let
 * them disagree, and the one thing a header showing an address must never do is
 * name a different key from the one that is about to sign.
 *
 * It also survives navigation. The kit stores the last address, so this reads
 * it back on load rather than making somebody reconnect on every page.
 */

interface Held {
  wallet: Connection | null;
  /** Before the first read finishes, we do not know. Not the same as "none". */
  known: boolean;
  /**
   * The network the wallet is pointed at, when it is not the one we are on.
   *
   * Null covers three cases that all mean "carry on": no wallet, the same
   * network, and a wallet that declined to say. Only a stated disagreement
   * lands here, because that is the only one worth stopping somebody over.
   */
  wrongNetwork: string | null;
  /**
   * An address that was let go because a different account owns it.
   *
   * One wallet belongs to one account. The kit remembers the last wallet per
   * browser, not per account, so signing in as somebody else used to carry the
   * previous person's wallet straight into the new session. Set when that is
   * caught, so the page can say why the wallet is gone.
   */
  taken: string | null;
  /**
   * Whether the connected wallet is linked to the signed in account: true,
   * false, or null while that is still being asked or nobody is signed in.
   */
  linked: boolean | null;
  /** Prove the connected wallet and link it to this account. */
  link: () => Promise<void>;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
}

const Context = createContext<Held | null>(null);

export function WalletProvider({
  account,
  children,
}: {
  /** The signed in account's id, or null. Decides whose wallet is allowed. */
  account: string | null;
  children: ReactNode;
}) {
  const [wallet, setWallet] = useState<Connection | null>(null);
  const [known, setKnown] = useState(false);
  const [taken, setTaken] = useState<string | null>(null);
  const [linked, setLinked] = useState<boolean | null>(null);
  /* Set by a pick made just now, so linking follows connecting without a
     second step. A wallet restored from the last visit is not asked to sign
     anything on page load. */
  const fresh = useRef(false);
  const toast = useToast();

  useEffect(() => {
    let alive = true;
    let stop: (() => void) | undefined;

    /*
      The kit is the largest thing this site can ship, and most visits never
      touch a wallet. So the cheap question is asked first, straight off local
      storage: has this browser ever connected one? If not, there is nothing to
      restore and nothing to watch, and the import never happens.

      The key belongs to the kit. Reading it here couples us to a detail of
      theirs, and the alternative is importing the whole library to ask.
    */
    if (window.localStorage.getItem("@StellarWalletsKit/selectedModuleId") === null) {
      setKnown(true);
      return;
    }

    void (async () => {
      const found = await restore();

      if (!alive) {
        return;
      }

      setWallet(found);
      setKnown(true);

      /*
        Somebody can switch accounts inside the extension without touching this
        page. Re-reading through `restore` rather than trusting the address in
        the event keeps the wallet's name and the address coming from the same
        place.
      */
      stop = await watch((address) => {
        if (!alive) {
          return;
        }

        if (address === undefined) {
          setWallet(null);
          return;
        }

        void restore().then((current) => {
          if (alive) {
            setWallet(current);
          }
        });
      });
    })();

    return () => {
      alive = false;
      stop?.();
    };
  }, []);

  const connect = useCallback(async () => {
    /* Null means the picker was closed. Whatever was connected stays. */
    const chosen = await openPicker();

    if (chosen !== null) {
      fresh.current = true;
      setTaken(null);
      setWallet(chosen);
    }
  }, []);

  /*
    Whether the connected wallet is somebody else's, this account's, or nobody's.

    Asked whenever the wallet or the account changes, which covers all three
    ways in: a wallet restored from the last session, one picked just now, and
    a different person signing in on the same browser. A wallet with no owner
    that was picked just now is linked straight away, so connecting a wallet
    while signed in is the whole of linking it: one signature, no second
    button somewhere else.
  */
  const prove = useCallback(
    async (address: string) => {
      const outcome = await linkWallet(address);

      if (outcome === "linked") {
        setLinked(true);
        toast("Wallet successfully linked to this account.");

        return;
      }

      if (outcome === "taken") {
        await forget();
        setWallet(null);
        setTaken(address);

        return;
      }

      /* Said out loud rather than left as a quiet "Not linked". A closed
         signature window and a wallet that cannot sign messages both used to
         end here with nothing on screen to say why. */
      if (outcome === "refused") {
        toast("Linking needs one signature from your wallet. Press Link to try again.", "error");
      } else if (outcome === "failed") {
        toast("We could not link that wallet. Press Link to try again.", "error");
      }
    },
    [toast],
  );

  useEffect(() => {
    const address = wallet?.address ?? null;

    setLinked(null);

    if (address === null || account === null) {
      return;
    }

    let alive = true;
    const justPicked = fresh.current;

    fresh.current = false;

    void ownerOf(address).then(async (owner) => {
      if (!alive) {
        return;
      }

      if (owner === account) {
        setLinked(true);

        return;
      }

      if (owner === null) {
        setLinked(false);

        /* Picked just now, or restored from an earlier visit without ever
           having been linked. The second is the case that kept asking people
           to press Link for a wallet they had already connected. Asked once
           per browser session, so somebody who declines is not asked again on
           every page they open. */
        const key = `stelhacks:link-asked:${account}:${address}`;
        const askedBefore = window.sessionStorage.getItem(key) !== null;

        if (justPicked || !askedBefore) {
          window.sessionStorage.setItem(key, "1");
          await prove(address);
        }

        return;
      }

      await forget();

      if (alive) {
        setWallet(null);
        setTaken(address);
      }
    });

    return () => {
      alive = false;
    };
  }, [wallet?.address, account, prove]);

  const link = useCallback(async () => {
    if (wallet !== null) {
      await prove(wallet.address);
    }
  }, [wallet, prove]);

  const disconnect = useCallback(async () => {
    await forget();
    setWallet(null);
  }, []);

  /*
    Which network the extension is on, asked whenever the wallet changes.

    A wallet extension keeps its own network setting and nothing keeps it in
    step with this deployment's. Signing across that gap does not fail politely:
    the extension opens, refuses, and says the transaction "is not possible at
    the moment", which reads as our bug at the last step of a long form. Asked
    here, once, so every surface that signs can say so before the prompt.
  */
  const [wrongNetwork, setWrongNetwork] = useState<string | null>(null);

  useEffect(() => {
    if (wallet === null) {
      setWrongNetwork(null);
      return;
    }

    let alive = true;

    const ask = () => {
      void walletNetwork().then((theirs) => {
        if (alive) {
          setWrongNetwork(theirs === null || theirs === ours ? null : theirs);
        }
      });
    };

    ask();

    /*
      Asked again whenever this tab comes back.

      Switching networks happens inside the extension and tells us nothing: the
      address does not change, so nothing here re-runs. Asked once, the notice
      would keep insisting on a setting the person has already gone and fixed,
      which is worse than not having noticed in the first place. Coming back to
      the tab is exactly the moment they have finished changing it.
    */
    const again = () => {
      if (document.visibilityState === "visible") {
        ask();
      }
    };

    document.addEventListener("visibilitychange", again);
    window.addEventListener("focus", again);

    /* And a slow poll, but only while we are the ones complaining. Some wallets
       are switched without this tab ever losing focus, and a notice that clears
       itself in a few seconds is the difference between a setting and a wall. */
    const polling =
      wrongNetwork === null ? undefined : window.setInterval(ask, 4_000);

    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("focus", again);

      if (polling !== undefined) {
        window.clearInterval(polling);
      }
    };
  }, [wallet, wrongNetwork]);

  const held = useMemo(
    () => ({ wallet, known, taken, linked, link, wrongNetwork, connect, disconnect }),
    [wallet, known, taken, linked, link, wrongNetwork, connect, disconnect],
  );

  return <Context.Provider value={held}>{children}</Context.Provider>;
}

export function useWallet(): Held {
  const held = useContext(Context);

  if (held === null) {
    throw new Error("useWallet was called outside the provider");
  }

  return held;
}

/** Enough of an address to recognise, with the middle left out. */
export function shorten(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}
