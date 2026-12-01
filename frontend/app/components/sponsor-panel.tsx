"use client";

import { useEffect, useState } from "react";

import { Button } from "./primitives";
import { Celebration } from "./celebration";
import { Modal } from "./modal";
import { useWallet } from "./wallet-context";
import { claimCredit, digestOf } from "../../lib/backers";
import { toSmallestUnit } from "../../lib/constitution";
import { explorerFor } from "../../lib/explorer";
import { units } from "../../lib/money";
import { FEE_THRESHOLD_DOLLAR_UNITS, PLATFORM_FEE_BPS } from "../../lib/organizing";
import {
  alreadyRunning,
  feeOn,
  placeName,
  sharesOf,
  sponsorAmounts,
  sponsorPlaces,
  sponsorTier,
  type Position,
  type Split,
} from "../../lib/sponsor";
import { accept, assetOf, balanceOf, type PrizeAsset } from "../../lib/trustline";
import type { Rules } from "../../lib/rules";
import { titleOf } from "../../lib/words";

/**
 * Putting money into somebody else's prize pool.
 *
 * The panel exists because a contribution is four decisions and a person should
 * make them in one place: which prize, how much, what it costs on top, and
 * whether it is still worth doing this late. Splitting them across a page and a
 * wallet prompt is how somebody ends up signing for a number they did not
 * expect.
 *
 * The cut is on screen before anything is signed, in the same figures the
 * contract will charge. It is charged **on top** of the contribution, so the
 * prize grows by exactly what was typed and the sponsor pays a little more than
 * that. Showing only the total, or only the contribution, would each hide one
 * half of a bargain the sponsor is entitled to see whole.
 */

type Step =
  | { at: "choosing" }
  | { at: "warned" }
  | { at: "signing" }
  | { at: "done"; hash: string }
  | { at: "failed"; why: string };

export function SponsorPanel({
  open,
  onClose,
  onComplete,
  contractId,
  rules,
  phase,
  positions,
  code,
}: {
  open: boolean;
  onClose: () => void;
  /** Refreshes chain-backed totals after a contribution lands. */
  onComplete?: () => void;
  contractId: string;
  rules: Rules;
  phase: number | null;
  positions: Position[];
  /** The prize token's ticker, or empty when it is not one we recognise. */
  code: string;
}) {
  const { wallet } = useWallet();
  const address = wallet?.address ?? null;

  /*
    The track first, then the position inside it.

    One flat list of "track · rank" was right while every event had a single
    track. With a sponsored category or two it becomes a dozen rows in which the
    same three words repeat, and the sponsor's actual first decision — which
    competition they are backing — is left to be inferred from a prefix. Asked
    in order, each question has one short answer.
  */
  const tracks = [...new Set(positions.map((one) => one.track))];
  const [track, setTrack] = useState(tracks[0] ?? "");
  /*
    Every place, until somebody narrows it.

    Null is every place; a list is the ranks somebody ticked. Several may be
    ticked at once, so a sponsor can stand behind first and second and leave
    third alone. The commonest sponsor wants the prizes bigger without picking
    a stranger, so every place is what is already filled in.
  */
  const [picked, setPicked] = useState<number[] | null>(null);
  const [split, setSplit] = useState<Split>("evenly");
  const [typed, setTyped] = useState("");
  /* What was typed beside each place, when places are picked one by one. */
  const [each, setEach] = useState<Record<number, string>>({});
  const [name, setName] = useState("");
  const [site, setSite] = useState("");
  const [about, setAbout] = useState("");
  const [step, setStep] = useState<Step>({ at: "choosing" });
  const [asset, setAsset] = useState<PrizeAsset | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);

  const inTrack = positions.filter((one) => one.track === track);
  /* A track that pays one place has nothing to spread over. Offering the
     choice anyway would be asking somebody to divide a hundred among one. */
  const only = inTrack.length === 1 ? inTrack[0] : undefined;
  const chosen =
    only !== undefined
      ? [only]
      : picked === null
        ? inTrack
        : inTrack.filter((one) => picked.includes(one.rank));
  const everyPlace = only === undefined && chosen.length === inTrack.length;
  /* Picked one by one: each place carries the amount typed beside it, and
     the total is their sum. Every place keeps one amount and a split rule. */
  const custom = only === undefined && !everyPlace;
  const spreading = everyPlace && chosen.length > 1;
  const position = chosen.length === 1 ? chosen[0] : undefined;
  const amountFor = (rank: number): bigint => {
    const written = each[rank]?.trim() ?? "";

    return written === "" ? BigInt(0) : toSmallestUnit(written);
  };
  const amount = custom
    ? chosen.reduce((sum, one) => sum + amountFor(one.rank), BigInt(0))
    : typed.trim() === ""
      ? BigInt(0)
      : toSmallestUnit(typed);
  const fee = feeOn(amount, feeBps(rules));
  const floor = rules.sponsorship.minBounty;

  /* What each place would get, worked out the way the contract works it out.
     Shown on the rows themselves, because "spread it evenly" is a promise and
     the figures are what make it one somebody can check before signing. */
  const shares = sharesOf(spreading ? amount : BigInt(0), chosen, split);
  const trackWorth = inTrack.reduce((sum, one) => sum + one.worth, BigInt(0));

  useEffect(() => {
    if (rules.prizeAsset === null) {
      return;
    }

    let alive = true;
    void assetOf(rules.prizeAsset).then((found) => alive && setAsset(found));

    return () => {
      alive = false;
    };
  }, [rules.prizeAsset]);

  useEffect(() => {
    if (address === null || rules.prizeAsset === null) {
      return;
    }

    let alive = true;
    void balanceOf(rules.prizeAsset, address).then((found) => alive && setHeld(found));

    return () => {
      alive = false;
    };
  }, [address, rules.prizeAsset, step]);

  /* A wallet that has never agreed to hold the prize token cannot be sent it,
     and cannot send it either. `null` is no trustline at all, which is a
     different answer from a balance of zero. */
  const needsTrustline = held === null && asset !== null && asset.kind === "issued";
  const short = held !== null && toSmallestUnit(held) < amount + fee;
  const belowFloor = amount > BigInt(0) && amount < floor;

  /* A free event stays under the fee line. The contract refuses a
     contribution that would carry the pool to five thousand, because the rate
     it froze is zero and otherwise opening just under the line and topping up
     from a second wallet would run an event of any size for nothing. Said here
     first, with the room that is left, rather than as a failed signature. */
  const pool = positions.reduce((sum, one) => sum + one.worth, BigInt(0));
  const room = FEE_THRESHOLD_DOLLAR_UNITS - pool;
  const overLine = feeBps(rules) < PLATFORM_FEE_BPS && amount > BigInt(0) && amount >= room;

  /* Trimmed and capped here rather than only on the way into the database,
     because these three strings are what the digest is taken over and what the
     row is written from. Hashing one spelling and storing another would leave a
     note on chain that nothing on our side can reproduce. */
  const said = {
    name: name.trim().slice(0, 80),
    url: site.trim().slice(0, 200),
    note: about.trim().slice(0, 500),
  };

  const ready =
    address !== null &&
    chosen.length > 0 &&
    amount > BigInt(0) &&
    /* The contract refuses a place with nothing behind it. */
    (!custom || chosen.every((one) => amountFor(one.rank) > BigInt(0))) &&
    !belowFloor &&
    !overLine &&
    !short &&
    !needsTrustline &&
    /* A name is asked for because it is the line that goes on somebody else's
       page. The other two are theirs to leave empty. */
    said.name.length > 0;

  async function acceptAsset() {
    if (address === null || asset === null) {
      return;
    }

    setAccepting(true);
    const outcome = await accept(address, asset);
    setAccepting(false);

    if (!outcome.ok && !outcome.refused) {
      setStep({ at: "failed", why: outcome.why });
    }

    if (outcome.ok && rules.prizeAsset !== null) {
      setHeld(await balanceOf(rules.prizeAsset, address));
    }
  }

  async function give() {
    if (address === null || chosen.length === 0) {
      return;
    }

    setStep({ at: "signing" });

    /* The note the contract has always taken, now over something. It is a
       digest of exactly the three fields below, so anybody can take the row we
       store, hash it themselves, and see whether it is what the sponsor signed
       for — which is what keeps a name on a sponsor wall from being ours to
       change afterwards. */
    const note = await digestOf(said);

    /* One place files against that place, every place against the whole
       table, and a chosen few against those ranks. The first two are the calls
       every deployed contract has; the third only newer ones do, so it is used
       only when nothing else says the same thing. */
    const outcome =
      position !== undefined
        ? await sponsorTier(contractId, address, position.track, position.rank, amount, note)
        : everyPlace
          ? await sponsorPlaces(contractId, address, track, amount, split, note)
          : await sponsorAmounts(
              contractId,
              address,
              track,
              chosen.map((one) => ({
                rank: one.rank,
                amount: amountFor(one.rank),
              })),
              note,
            );

    if (!outcome.ok) {
      setStep({ at: "failed", why: outcome.why ?? "the wallet refused it" });

      return;
    }

    /* Asks to be named for it, and does not wait. The money is on the chain
       either way; a credit request that failed to reach us is a line missing
       from a wall, not a donation that went wrong. */
    void claimCredit(contractId, address, said);

    setStep({ at: "done", hash: outcome.hash });
  }

  /* The warning is a step rather than a sentence, because it is asking a
     question. A track's teams chose what to build against the prize that was on
     the page when they started, and a sponsor arriving in the last week should
     decide knowingly rather than read a line of grey text. */
  function begin() {
    if (alreadyRunning(phase) && step.at === "choosing") {
      setStep({ at: "warned" });

      return;
    }

    void give();
  }

  function finish() {
    onClose();
    onComplete?.();
  }

  return (
    <>
      {/* Outside the modal rather than on its last screen. The panel scrolls
          its own overflow and is animated with a transform, and both of those
          are things a fixed, full screen canvas inside it would be measured
          and clipped against. Out here it covers the window, which is the
          whole idea. */}
      <Celebration fire={step.at === "done"} />

      <Modal open={open} onClose={onClose} title="Sponsor this hackathon">
        {step.at === "done" ? (
          <Done hash={step.hash} amount={units(amount)} code={code} onClose={finish} />
        ) : step.at === "warned" ? (
          <Warning onGoBack={() => setStep({ at: "choosing" })} onCarryOn={() => void give()} />
        ) : (
          /* Headings and figures, and nothing between them.

             Every line this form used to carry was true and none of it was being
             read: somebody arrives here having already pressed Donate, and what
             they need is which prize, how much, and what it costs. The one thing
             that is genuinely a decision rather than a description — that a late
             contribution will not have drawn anybody in — is a step of its own
             below, where it has to be answered instead of scrolled past. */
          <div className="grid gap-7">
            <h2 className="display text-[1.5rem] font-bold text-ink">Sponsor this hackathon</h2>

            {/* Shown even when there is only one, so a single track event
                still names the competition being backed somewhere on the
                form. */}
            <div className="grid gap-2.5">
              <p className={LABEL}>Track</p>

              <div className="flex flex-wrap gap-2">
                {tracks.map((one) => (
                  <button
                    key={one}
                    type="button"
                    onClick={() => {
                      setTrack(one);
                      setPicked(null);
                    }}
                    className={`rounded-full px-4 py-2 text-[0.9375rem] transition-colors duration-150 ease-settle ${
                      one === track
                        ? "bg-ink text-paper"
                        : "text-ink-soft ring-1 ring-inset ring-rule hover:text-ink hover:ring-ink"
                    }`}
                  >
                    {titleOf(one)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-2.5">
              <p className={LABEL}>Prize</p>

              <div className="grid gap-2">
                {/* First, and selected by default. A sponsor who wants one
                    place can still say so; what they should not have to do is
                    pick a winner in order to give. */}
                {only === undefined && (
                  <button
                    type="button"
                    onClick={() => setPicked(everyPlace ? [] : null)}
                    aria-pressed={everyPlace}
                    className={`${CHOICE} ${everyPlace ? CHOSEN : UNCHOSEN}`}
                  >
                    <span className="flex items-center gap-3 text-[0.9375rem] font-semibold text-ink">
                      <Tick on={everyPlace} />
                      All places{" "}
                      <span className="font-normal text-ink-faint">({inTrack.length})</span>
                    </span>

                    <span className="tabular text-[0.9375rem] font-semibold text-verified">
                      {units(trackWorth)} {code}
                      {everyPlace && amount > BigInt(0) && (
                        <span className="ml-2 text-[0.8125rem] font-semibold text-signal-deep">
                          + {units(amount)}
                        </span>
                      )}
                    </span>
                  </button>
                )}

                {inTrack.map((one) => {
                  const at = chosen.indexOf(one);
                  const on = at !== -1;
                  const gets = spreading && on ? (shares[at] ?? BigInt(0)) : BigInt(0);
                  const toggle = () =>
                    setPicked(
                      on
                        ? chosen.filter((other) => other !== one).map((other) => other.rank)
                        : [...chosen, one].map((other) => other.rank),
                    );

                  return (
                    <div
                      key={`${one.track}-${one.rank}`}
                      className={`${CHOICE} ${on ? CHOSEN : UNCHOSEN}`}
                    >
                      <button
                        type="button"
                        onClick={toggle}
                        aria-pressed={on}
                        className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left"
                      >
                        <span className="flex items-center gap-3 text-[0.9375rem] text-ink">
                          {only === undefined && <Tick on={on} />}
                          {placeName(one.rank)}
                        </span>

                        <span className="tabular text-[0.9375rem] font-semibold text-verified">
                          {units(one.worth)} {code}
                          {/* The share this place would get, on the place
                              itself, so it can be checked before signing. */}
                          {gets > BigInt(0) ? (
                            <span className="ml-2 text-[0.8125rem] font-semibold text-signal-deep">
                              + {units(gets)}
                            </span>
                          ) : (
                            !custom &&
                            one.worth > one.frozen && (
                              <span className="ml-2 text-[0.8125rem] font-normal text-ink-faint">
                                was {units(one.frozen)}
                              </span>
                            )
                          )}
                        </span>
                      </button>

                      {custom && on && (
                        <span className="relative w-32 shrink-0">
                          <input
                            inputMode="decimal"
                            value={each[one.rank] ?? ""}
                            onChange={(event) =>
                              setEach({
                                ...each,
                                [one.rank]: event.target.value,
                              })
                            }
                            placeholder="0"
                            aria-label={`Amount for ${placeName(one.rank)}`}
                            className="tabular h-10 w-full rounded-[0.5rem] bg-paper pl-3 pr-14 text-[1rem] text-ink ring-1 ring-inset ring-rule outline-none focus:ring-2 focus:ring-ink"
                          />

                          <span className="tabular pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[0.8125rem] font-semibold text-ink-soft">
                            {code}
                          </span>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Only where it decides something. With one place in the track
                the two rules agree. */}
            {spreading && (
              <div className="grid gap-2.5">
                <p className={LABEL}>Split</p>

                <div className="grid grid-cols-2 gap-2">
                  <Divide
                    chosen={split === "evenly"}
                    onPick={() => setSplit("evenly")}
                    name="Equally"
                  />

                  <Divide
                    chosen={split === "byWorth"}
                    onPick={() => setSplit("byWorth")}
                    name="By prize size"
                  />
                </div>
              </div>
            )}

            {custom ? (
              <p className="flex items-baseline justify-between text-[0.9375rem]">
                <span className={LABEL}>Total</span>
                <span className="tabular font-semibold text-ink">
                  {units(amount)} {code}
                </span>
              </p>
            ) : (
              <div className="grid gap-2.5">
                <label htmlFor="sponsor-amount" className={LABEL}>
                  Amount
                </label>

                {/* The floor is the placeholder: the smallest thing that can be
                  typed here. The refusal spells it out if they go under. */}
                <div className="relative">
                  <input
                    id="sponsor-amount"
                    inputMode="decimal"
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                    placeholder={units(floor)}
                    className={`${INPUT} tabular pr-20 text-[1.125rem]`}
                  />

                  <span className="tabular pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[0.9375rem] font-semibold text-ink-soft">
                    {code}
                  </span>
                </div>
              </div>
            )}

            {/* Who is backing it, which the chain cannot hold. The three are
                hashed together into the note the contract stores against this
                contribution, so what ends up on the wall is what was signed
                for. */}
            <div className="grid gap-4 border-t border-rule pt-6">
              <p className="text-[1.0625rem] font-bold text-ink">Sponsor details</p>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="sponsor-name"
                  label="Company or name"
                  value={name}
                  onChange={setName}
                  placeholder="Acme Labs"
                />

                <Field
                  id="sponsor-site"
                  label="Website"
                  value={site}
                  onChange={setSite}
                  placeholder="https://"
                />
              </div>

              <div className="grid gap-2.5">
                <label htmlFor="sponsor-about" className={LABEL}>
                  About
                </label>

                <textarea
                  id="sponsor-about"
                  rows={3}
                  value={about}
                  onChange={(event) => setAbout(event.target.value)}
                  placeholder="A short description"
                  className="w-full resize-y rounded-[0.625rem] bg-paper px-4 py-3 text-[1rem] leading-relaxed text-ink ring-1 ring-inset ring-rule outline-none transition-shadow duration-150 ease-settle focus:ring-2 focus:ring-ink"
                />
              </div>
            </div>

            {/* The bargain, whole. Three lines rather than one total, because
                the middle one is the only place anybody learns what we take. */}
            <dl className="grid gap-2.5 rounded-[0.875rem] bg-paper-sunk p-5 text-[0.9375rem]">
              <Line name={chosen.length > 1 ? "To the winners" : "To the winner"}>
                {units(amount)} {code}
              </Line>

              <Line name={`Platform fee (${(feeBps(rules) / 100).toFixed(1)}%)`}>
                {units(fee)} {code}
              </Line>

              <div className="border-t border-rule pt-2.5">
                <Line name="Total" strong>
                  {units(amount + fee)} {code}
                </Line>
              </div>
            </dl>

            <Trouble
              address={address}
              belowFloor={belowFloor}
              overLine={overLine}
              room={room > BigInt(0) ? units(room) : "0"}
              floor={units(floor)}
              short={short}
              held={held}
              code={code}
              named={said.name.length > 0}
              step={step}
            />

            <div className="flex flex-wrap items-center gap-3">
              {needsTrustline && asset?.kind === "issued" ? (
                <Button disabled={accepting} onClick={() => void acceptAsset()}>
                  {accepting ? "Signing" : `Accept ${asset.code} first`}
                </Button>
              ) : (
                <Button disabled={!ready || step.at === "signing"} onClick={begin}>
                  {step.at === "signing" ? "Signing" : "Add to the prize"}
                </Button>
              )}

              <Button intent="quiet" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

/** The square beside a place, so several can be seen to be ticked at once. */
function Tick({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid size-[1.125rem] shrink-0 place-items-center rounded-[0.3rem] ${
        on ? "bg-ink text-paper" : "ring-1 ring-inset ring-rule-strong"
      }`}
    >
      {on && (
        <svg
          viewBox="0 0 16 16"
          className="size-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      )}
    </span>
  );
}

/** One of the two ways to divide a contribution over a table. */
function Divide({ chosen, onPick, name }: { chosen: boolean; onPick: () => void; name: string }) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={chosen}
      className={`${CHOICE} justify-center ${chosen ? CHOSEN : UNCHOSEN}`}
    >
      <span className="text-[0.9375rem] font-semibold text-ink">{name}</span>
    </button>
  );
}

/* One look for every control on the form, matching the create form. */
const LABEL = "text-[0.9375rem] font-semibold text-ink";
const INPUT =
  "h-12 w-full rounded-[0.625rem] bg-paper px-4 text-[1rem] text-ink ring-1 ring-inset ring-rule outline-none transition-shadow duration-150 ease-settle focus:ring-2 focus:ring-ink";
const CHOICE =
  "flex items-center justify-between gap-4 rounded-[0.75rem] px-4 py-3 text-left transition-colors duration-150 ease-settle";
const CHOSEN = "bg-signal/15 ring-2 ring-inset ring-signal-deep";
const UNCHOSEN = "bg-paper ring-1 ring-inset ring-rule hover:bg-paper-sunk";

/** One labelled line, because three of them in a row is three of the same thing. */
function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="grid gap-2.5">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>

      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={INPUT}
      />
    </div>
  );
}

/** Whatever is stopping this from going through, said once. */
function Trouble({
  address,
  belowFloor,
  overLine,
  room,
  floor,
  short,
  held,
  code,
  named,
  step,
}: {
  address: string | null;
  belowFloor: boolean;
  /** Whether this would carry a free event's pool to the fee line. */
  overLine: boolean;
  /** How much a free event can still take, formatted. */
  room: string;
  floor: string;
  short: boolean;
  held: string | null;
  code: string;
  /** Whether the sponsor has given a name to be credited under. */
  named: boolean;
  step: Step;
}) {
  const said =
    step.at === "failed"
      ? step.why
      : address === null
        ? "Connect a wallet to add to this prize."
        : belowFloor
          ? `The rules set the smallest contribution at ${floor} ${code}.`
          : overLine
            ? `This hackathon is free because its prize is under 5,000 ${code}, and contributions cannot take it past that. It can take less than ${room} ${code} more.`
            : short
            ? `This wallet holds ${held ?? "0"} ${code}, which does not cover the contribution and the fee.`
            : !named
              ? "Say who to credit. It goes on the wall once the organizer agrees to it."
              : null;

  if (said === null) {
    return null;
  }

  return <p className="text-[0.9375rem] leading-relaxed text-broken">{said}</p>;
}

/**
 * The question a late contribution deserves to be asked.
 *
 * Borrowed in substance from what every hackathon platform has learned to say,
 * and worth saying: teams pick what to build against the prize that was on the
 * page the day they started. Money arriving afterwards reaches the winner all
 * the same, but it did not draw anybody in, and a sponsor paying for reach
 * should know which one they are buying.
 */
function Warning({ onGoBack, onCarryOn }: { onGoBack: () => void; onCarryOn: () => void }) {
  return (
    <div className="grid gap-5">
      <div>
        <p className="label text-[0.8125rem] text-signal-deep dark:text-signal">Before you do</p>
        <h2 className="display mt-1 text-[1.5rem] font-bold text-ink">
          This hackathon has already started
        </h2>
      </div>

      <p className="text-[0.9375rem] leading-relaxed text-ink-soft">
        Teams chose what to build against the prize that was on the page when they signed up. Your
        contribution still reaches whoever wins, and it cannot be taken back out, but it will not
        have brought anybody in.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onCarryOn}>Add it anyway</Button>
        <Button intent="quiet" onClick={onGoBack}>
          Go back
        </Button>
      </div>
    </div>
  );
}

/**
 * The one screen in this product that throws something in the air.
 *
 * What it is celebrating is worth being plain about: somebody has just put
 * their own money into a prize for strangers, and it cannot be taken back out.
 * Every other confirmation here is a digest and a sentence, which is right for
 * a receipt and wrong for this.
 *
 * What is left is the figure, the one thing that has not happened yet, and a
 * way to go and look. The heading said in words what the figure says in
 * numbers, and the sixty four characters under it were a transaction hash
 * printed for somebody to copy by hand — both went, and the hash came back as
 * the link it always wanted to be.
 */
function Done({
  hash,
  amount,
  code,
  onClose,
}: {
  hash: string;
  amount: string;
  code: string;
  onClose: () => void;
}) {
  return (
    <div className="grid gap-5">
      <p className="label flex items-center gap-2 text-[0.8125rem] text-verified">
        <span aria-hidden className="size-1.5 rounded-full bg-verified" />
        On the chain
      </p>

      <p className="tabular text-[2rem] font-bold leading-none text-verified">
        {amount}
        {code === "" ? "" : ` ${code}`} donated
      </p>

      <p className="text-[0.9375rem] leading-relaxed text-ink-soft">
        Your name goes on the wall once the organizer says yes. The money is already there either
        way.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onClose}>Done</Button>

        {/* The receipt, where a receipt can actually be read. This is the one
            claim on the screen that is not ours to make, so it opens at
            somebody else's record of it rather than restating ours. */}
        <a
          href={explorerFor("tx", hash)}
          target="_blank"
          rel="noreferrer"
          className="text-[0.9375rem] font-bold text-ink underline decoration-rule underline-offset-4 transition-colors hover:decoration-ink"
        >
          View the transaction ↗
        </a>
      </div>
    </div>
  );
}

function Line({
  name,
  strong,
  children,
}: {
  name: string;
  strong?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={strong ? "font-bold text-ink" : "text-ink-soft"}>{name}</dt>
      <dd className={`tabular ${strong ? "font-bold text-ink" : "text-ink-soft"}`}>{children}</dd>
    </div>
  );
}

/**
 * The cut this event announced, read from its own frozen rules.
 *
 * The constitution carries it and the contract charges it; a constant here
 * would be a second opinion about somebody's money. Zero is a real answer and
 * the common one for community events.
 */
function feeBps(rules: Rules): number {
  return rules.platformFeeBps;
}
