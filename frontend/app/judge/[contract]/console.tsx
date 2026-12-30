"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { ButtonLink } from "../../components/primitives";
import { Failure, useToast } from "../../components/toast";
import { useWallet } from "../../components/wallet-context";
import { asCriterionWords, type CriterionWords } from "../../../lib/criteria";
import type { JudgeRoom, Scores } from "../../../lib/judge-scores";
import { phaseName } from "../../../lib/phase";
import { picksOf, type Pick } from "../../../lib/picks";
import type { Card } from "../../../lib/project";
import { rulesFor, type Rules } from "../../../lib/rules";
import { phaseOf } from "../../../lib/running";
import { arg, send, type Arg } from "../../../lib/send";
import { entriesOf, type Entry } from "../../../lib/submissions";
import { useAiReview } from "./ai-review";
import { Panel } from "./panel";

/**
 * Everything the judges' panel reads and signs.
 *
 * The rules, the projects and the winners come from the contract. The scores,
 * the notes and the AI review come from us, because they are for the bench and
 * are never published. Only choosing winners and answering a list are signed:
 * they are what pays people.
 */

const SCREENING = 3;
const JUDGING = 4;

interface Chain {
  phase: number | null;
  rules: Rules | null;
  entries: Entry[];
  picks: Record<string, Pick> | null;
}

async function readChain(contractId: string): Promise<Chain> {
  const [phase, rules, entries] = await Promise.all([
    phaseOf(contractId),
    rulesFor(contractId).catch(() => null),
    entriesOf(contractId, false),
  ]);
  const picks =
    rules !== null && phase !== null && phase >= JUDGING
      ? await picksOf(contractId, rules.bench, rules.tracks.map((track) => track.id))
      : {};

  return { phase, rules, entries, picks };
}

export function JudgeConsole({ contractId }: { contractId: string }) {
  const { wallet } = useWallet();
  const tell = useToast();
  const [chain, setChain] = useState<Chain | null>(null);
  const [room, setRoom] = useState<JudgeRoom | null>(null);
  const [cards, setCards] = useState<Record<number, Card>>({});
  const [words, setWords] = useState<CriterionWords>({});
  const [signing, setSigning] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const ai = useAiReview(contractId);

  const loadRoom = useCallback(async () => {
    const answer = await fetch(`/api/judge-scores?contract=${contractId}`, { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<JudgeRoom>) : null))
      .catch(() => null);

    if (answer !== null) {
      setRoom(answer);
    }
  }, [contractId]);

  const refresh = useCallback(async () => {
    const [found] = await Promise.all([readChain(contractId).catch(() => null), loadRoom()]);

    if (found !== null) {
      setChain(found);
    }
  }, [contractId, loadRoom]);

  useEffect(() => {
    void refresh();

    /* Names and pictures are ours rather than the chain's. Losing them costs
       the page its looks and not its work. */
    void fetch(`/api/cards?contract=${contractId}`)
      .then((answer) => answer.json() as Promise<{ cards: Record<number, Card> }>)
      .then((said) => setCards(said.cards))
      .catch(() => undefined);

    void fetch(`/api/hackathon?contract=${contractId}`)
      .then((answer) => (answer.ok ? (answer.json() as Promise<{ criteria?: unknown }>) : null))
      .then((said) => setWords(asCriterionWords(said?.criteria) ?? {}))
      .catch(() => undefined);
  }, [contractId, refresh]);

  /* The room is shared, so somebody else's score or answer has to turn up here
     without a reload. Only while the page is being looked at. */
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    }, 30_000);

    return () => clearInterval(timer);
  }, [refresh]);

  async function sign(method: string, build: (address: string) => Promise<Arg[]>, done: string) {
    if (wallet === null) {
      return;
    }

    setSigning(true);
    setRefused(null);

    const sent = await send(contractId, method, await build(wallet.address), wallet.address);

    if (sent.ok) {
      tell(done);

      /* Tells the other judges now rather than at the collection service's next
         look. That look repeats it, so a failure here loses nothing. */
      void fetch("/api/winners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contract: contractId }),
      }).catch(() => undefined);
    } else if (!sent.refused) {
      setRefused(sent.why);
    }

    await refresh();
    setSigning(false);
  }

  if (chain === null || room === null || ai.panel === null) {
    return <p className="label text-ink-faint">Opening the panel</p>;
  }

  if (room.access === "signed-out" || ai.panel.access === "signed-out") {
    return (
      <Box title="Sign in to judge">
        <p>This page is for the judges and the organizer. Use the account your judge wallet is linked to.</p>
        <div className="mt-5">
          <ButtonLink href={`/login?next=${encodeURIComponent(`/judge/${contractId}`)}`}>Sign in</ButtonLink>
        </div>
      </Box>
    );
  }

  if (room.access === "denied" || ai.panel.access === "denied") {
    return (
      <Box title="Link your judge wallet first">
        <p>
          This account is not linked to a wallet that judges this hackathon. Link it on your{" "}
          <Link href="/account" className="text-ink underline underline-offset-4">
            account page
          </Link>{" "}
          and come back.
        </p>
      </Box>
    );
  }

  const { phase, rules } = chain;

  if (rules === null || phase === null) {
    return <Box title="This hackathon could not be read">Try again in a moment.</Box>;
  }

  if (phase < SCREENING) {
    return (
      <Box title="Judging has not opened yet">
        It starts once submissions close. The hackathon is now at: {phaseName(phase)}.
      </Box>
    );
  }

  return (
    <>
      <Panel
        contractId={contractId}
        phase={phase}
        rules={rules}
        entries={chain.entries}
        cards={cards}
        words={words}
        picks={chain.picks}
        room={room}
        ai={ai.panel}
        aiBusy={ai.busy}
        wallet={wallet?.address ?? null}
        busy={signing}
        onStart={ai.start}
        onShortlist={ai.keepShortlist}
        reloadAi={ai.load}
        onSave={async (track: string, team: number, scores: Scores, note: string) => {
          const answer = await fetch("/api/judge-scores", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contract: contractId, track, team, scores, note }),
          }).catch(() => null);

          if (answer === null || !answer.ok) {
            const said = (await answer?.json().catch(() => null)) as { error?: string } | null;

            return said?.error ?? "Your score could not be saved. Try again.";
          }

          tell("Score saved");
          await loadRoom();

          return null;
        }}
        onPropose={(track, teams) =>
          void sign(
            "propose_winners",
            async (address) => [await arg.address(address), await arg.symbol(track), await arg.u32s(teams)],
            "Winners sent",
          )
        }
        onAnswer={(track, round, agrees) =>
          void sign(
            "answer_winners",
            async (address) => [
              await arg.address(address),
              await arg.symbol(track),
              await arg.u32(round),
              await arg.bool(agrees),
            ],
            "Answer sent",
          )
        }
      />

      <Failure why={refused ?? ai.refused} />
    </>
  );
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[1.25rem] bg-paper-deep p-8 ring-1 ring-rule-neutral">
      <h2 className="text-[1.25rem] font-semibold text-ink">{title}</h2>
      <div className="mt-3 max-w-[40rem] text-[1rem] leading-relaxed text-ink-soft">{children}</div>
    </div>
  );
}
