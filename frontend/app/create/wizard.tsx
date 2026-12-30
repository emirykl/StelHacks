"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { Button, ButtonLink } from "../components/primitives";
import { SubRosaSeal } from "../components/sub-rosa";
import { TagField } from "../components/tag-field";
import { ImagePicker } from "./image-picker";
import { useWallet } from "../components/wallet-context";
import { deploy, send, type Sent } from "../../lib/send";
import { OFFERED_ASSETS, PRIZE_ASSETS } from "../../lib/money";
import { feeBpsForPrize, type Suggestion } from "../../lib/organizing";
import {
  disordered,
  momentAt,
  screeningAfter,
  secondsAt,
  suggestedFrom,
  withStart,
  withSubmission,
  type Dates,
} from "../../lib/hackathon-dates";
import { offsetOf } from "../../lib/time-zone";
import { proveAddressHex } from "../../lib/wallet";
import { isAccountAddress } from "../../lib/address";
import { rulesFor } from "../../lib/rules";
import { symbolOf, titleOf } from "../../lib/words";
import {
  asCriterionWords,
  criteriaDigest,
  DESCRIPTION_LIMIT,
  type CriterionWords,
} from "../../lib/criteria";
import {
  OPEN_TO_SPONSORS,
  WEIGHT_TOTAL_BPS,
  configureArgs,
  createArgs,
  feeFor,
  toSmallestUnit,
  totalPrize,
  type Draft,
  type FieldRule,
  type SubmissionFields,
  type Track,
} from "../../lib/constitution";
import { Failure } from "../components/toast";

/**
 * Writing the rules, before they are frozen.
 *
 * Everything on this form ends up inside one hashed object. After the lock it
 * cannot be edited, only cancelled, so the form's job is not to be quick: it is
 * to make the two things that decide an outcome impossible to get wrong without
 * noticing. Those are the prize table, which the vault has to match exactly,
 * and the rubric weights, which have to add up.
 *
 * Both are shown as running totals rather than validated on submit. A number
 * that goes wrong should look wrong while it is being typed.
 *
 * Four short steps of two columns rather than one long page. Any step can be
 * opened at any time, and the last one lists whatever is still missing with a
 * way straight to it, so nothing is found by scrolling back up.
 */

const STEPS = ["Basics", "Tracks and prizes", "Dates and judges", "Rules"] as const;

/**
 * The core wasm already uploaded to the network, from `docs/deployments.md`.
 *
 * This form used to ask for a contract address and note that it was "the
 * hackathon contract you deployed", which put a command line step in the middle
 * of a web form and asked for its output. Every event deploys its own instance
 * anyway, so the form deploys one: the address is a consequence of pressing the
 * button, not a prerequisite for it.
 */
/*
  The core wasm this build deploys, from `docs/deployments.md`.

  It has to be the build that understands the constitution this file writes. The
  document is at version six and the contract checks that field before reading
  anything else, so deploying the version five wasm would leave an organizer
  watching a deploy succeed and the very next call refuse, with nothing on
  screen to connect the two.

  Changing the contract therefore means uploading the new wasm and changing this
  line, in that order. Until the upload lands the deploy fails outright, which
  is the failure worth having: it names the missing step instead of appearing
  three calls later as a rejected document.
*/
const CORE_WASM = "b565f6c5296df3ec7677cab2bedee7ac44b0ba4616ef96dd515c8a5c4d43b98f";

export function Wizard({
  userId,
  editing = null,
  suggested = null,
}: {
  userId: string;
  /**
   * The hackathon whose draft rules are being rewritten, or nothing when this
   * is a new one.
   *
   * The same form either way, because it is the same document. A separate edit
   * screen would be a second place for the rules to be described and the two
   * would drift, which on a form whose output gets hashed and frozen is the
   * kind of drift nobody finds until it is permanent.
   */
  editing?: string | null;
  /** What the approved application already answered, for the first event. */
  suggested?: Suggestion | null;
}) {
  const { wallet, known, wrongNetwork } = useWallet();
  const router = useRouter();
  const [step, setStep] = useState(0);

  const [asset, setAsset] = useState<string>(OFFERED_ASSETS[0].contract);
  const [tracks, setTracks] = useState<Track[]>([blankTrack()]);
  const [judges, setJudges] = useState<string[]>([""]);

  /* How the final score is split. The standard answer is the judges alone; the
     other two exist because a hackathon whose crowd was let in one approval at
     a time can be decided by that crowd without it being a popularity contest
     between strangers. */
  /* Public is the discoverable default. The organizer must deliberately close
     the gallery, and the choice is then frozen into the constitution. */
  const [visibility, setVisibility] = useState<0 | 1 | 2>(0);
  /* On unless the organizer turns it off. A judge who never scores otherwise
     costs a project its place for something the team did not do, and the
     organizer who wants a human verdict and nothing else can say so here, in
     the rules every entrant reads. */
  const [aiStandsIn, setAiStandsIn] = useState(true);
  const [dates, setDates] = useState(() => startingDates(suggested));
  const [settlementDelay, setSettlementDelay] = useState(86_400);
  /* A week across two moves. Enough for the thing that actually happens — a
     build window slipping once because half the field asked — without turning
     a published schedule into a suggestion. */
  const [allowance, setAllowance] = useState(2);
  /*
    Reviewed by default, and that is the cautious end rather than the common
    one. An organizer who meant an open event and left this alone signs once per
    applicant; one who meant to screen and left it open finds strangers already
    admitted to rules they never agreed to, and cannot take it back.
  */
  const [openRegistration, setOpenRegistration] = useState(false);
  /* Open by default. A hackathon nobody can help fund is the outcome of
     nobody thinking about this field, and there is no way back from it once
     the rules freeze. Taking money costs a participant nothing: the prize
     table only ever grows, and every contribution lands on a position that
     was announced before they entered. */
  const [sponsorship, setSponsorship] = useState<"closed" | "money" | "categories">("money");

  /* What a submission has to carry. The default is the one most events mean:
     show the code, everything else offered and nothing else demanded. */
  const [requires, setRequires] = useState<SubmissionFields>({
    repository: "required",
    demoVideo: "optional",
    liveUrl: "optional",
    pitchDeck: "optional",
    deployedContract: "optional",
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Sent | null>(null);

  /* The address of a hackathon that reached the chain but whose description did
     not save. Its presence is what turns the form into a way out. */
  const [made, setMade] = useState<string | null>(null);

  /* What the hackathon looks like. None of it decides anything, so none of it
     is in the constitution and none of it is frozen; it is written beside the
     contract afterwards and can be corrected. */
  const [name, setName] = useState(suggested?.name ?? "");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState(suggested?.location ?? "");
  const [tags, setTags] = useState("");
  const [logo, setLogo] = useState("");
  const [banner, setBanner] = useState("");

  /* The ticker for whichever token was picked, so an amount typed three cards
     further down says what it is an amount of. Empty until one is chosen, which
     is also when the prize boxes are still meaningless. */
  const assetCode = PRIZE_ASSETS.find((choice) => choice.contract === asset)?.code ?? "";

  /*
    What a lumen costs, read once when lumens are what this event pays in.

    Prizes are typed in dollars, because that is the unit an organizer has a
    budget in and the unit a participant compares two hackathons in. The
    contract holds tokens, so the two have to be reconciled somewhere, and the
    honest place is here, in the open, at a rate that is shown before anybody
    signs. Read through our own route rather than straight from the price feed:
    the answer is the same for everybody, and this is the one number on the form
    that decides how much money is committed.
  */
  const [rate, setRate] = useState<number | null>(null);

  useEffect(() => {
    if (assetCode !== "XLM") {
      return;
    }

    let live = true;

    void fetch("/api/rate")
      .then((answer) => answer.json() as Promise<{ price: number | null }>)
      .then((said) => {
        if (!live) {
          return;
        }

        setRate(said.price);
      })
      .catch(() => null);

    return () => {
      live = false;
    };
  }, [assetCode]);

  /* One dollar is one USDC by definition, so the stablecoin needs no quote and
     must not wait for one. */
  const quote = assetCode === "USDC" ? 1 : rate;

  /*
    Editing takes the amounts in the token, not in dollars.

    A new hackathon is budgeted in dollars, because that is the unit an
    organizer thinks in. An existing one already has a prize table in the token,
    frozen into a draft on chain, and showing it back in dollars would mean
    converting out at one rate and back in at another. Opening the form and
    saving it untouched would then change every prize, which is the one thing an
    edit screen must never do.
  */
  const inTokens = editing !== null;

  /* One is the identity here: an amount already in the token converts to
     itself, so the same pipeline serves both modes without a second path. */
  const priceOfOne = inTokens ? 1 : quote;

  /*
    Free under five thousand dollars in prizes, five percent from five
    thousand up, for everybody.

    Worked out from the prize every time, drafts included. The contract now
    refuses a table of five thousand or more that does not carry the platform
    rate, so a draft keeping the rate it was first saved with would be a draft
    that can no longer be created once its prize grew past the line.
  */
  const statedPrizeDollars = useMemo(() => totalPrize(tracks), [tracks]);
  const feeBps = feeBpsForPrize(statedPrizeDollars);

  /*
    The prize table as the contract will hold it.

    Everything typed above this line is in whichever unit the mode asks for.
    Everything below it, including the figure the vault is asked for and the
    amounts written into the frozen rules, is in the token. Converting once,
    here, is what keeps a form that reads in dollars from ever encoding a dollar
    into a field that means lumens.
  */
  const priced = useMemo(
    () =>
      tracks.map((track) => ({
        ...track,
        /* The one place a name becomes the contract's identifier. What is held
           in the form is what somebody typed; what is hashed into the
           constitution is its symbol, and everything that shows one back turns
           it into words again. */
        id: symbolOf(track.id),
        criteria: track.criteria.map((criterion) => ({
          ...criterion,
          id: symbolOf(criterion.id),
        })),
        prizes: track.prizes.map((prize) => ({
          ...prize,
          amount: inAsset(prize.amount, priceOfOne),
        })),
      })),
    [tracks, priceOfOne],
  );

  const total = useMemo(() => totalPrize(priced), [priced]);

  /* Rounded down, the way the contract rounds it, so the number on screen is
     the number the vault will be asked for rather than one a rounding rule
     later disagrees with by a stroop. */
  const fee = (total * BigInt(feeBps)) / BigInt(10_000);
  const deposit = total + fee;

  /*
    One figure per line of the card below, in the token.

    Each line used to carry the same money twice, once in each unit, which is
    six numbers for three amounts and leaves the reader working out which two
    of them are the same. The token is the one worth showing: it is what the
    vault is asked for and what the frozen rules encode, and in dollar mode it
    is what the typed dollars came to at today's rate.

    A dash rather than zero when a dollar figure has no rate to convert at. The
    amounts are genuinely unknown then, and zero is a number somebody could
    read as a free event.
  */
  const figure = (units: bigint): string =>
    !inTokens && quote === null
      ? "…"
      : `${format(units)}${assetCode.length > 0 ? ` ${assetCode}` : ""}`;

  const platformFee = wallet === null ? null : feeFor(feeBps);

  /*
    The draft as it stands, put back into the form.

    Read from the contract rather than from our tables, because the contract is
    what holds the rules and what `configure` will be checked against. The
    presentation columns come from our side, since the chain has never heard of
    a tagline.

    Loading is its own state rather than an empty form that fills in. A form
    that appears blank and then repopulates is one somebody starts typing into,
    and every keystroke before the answer arrives is lost.
  */
  const [loading, setLoading] = useState(editing !== null);

  useEffect(() => {
    if (editing === null) {
      return;
    }

    let live = true;

    void (async () => {
      const [rules, written] = await Promise.all([
        rulesFor(editing).catch(() => null),
        fetch(`/api/hackathon?contract=${editing}`)
          .then((answer) => (answer.ok ? answer.json() : null))
          .catch(() => null),
      ]);

      if (!live) {
        return;
      }

      if (rules !== null) {
        setAsset(rules.prizeAsset ?? "");
        setJudges(rules.judgeAddresses.length > 0 ? rules.judgeAddresses : [""]);
        setDates({
          opens: momentAt(rules.schedule.registrationOpens),
          registrationCloses: momentAt(rules.schedule.registrationCloses),
          submissionCloses: momentAt(rules.schedule.submissionCloses),
          judgingCloses: momentAt(rules.schedule.judgingCloses),
        });
        setSettlementDelay(rules.settlementDelay);
        setAllowance(closestAllowance(rules.extensions));
        setRequires(rules.requires);
        setOpenRegistration(rules.openRegistration);
        setVisibility(asVisibility(rules.visibility));
        setAiStandsIn(rules.aiStandsIn);

        setTracks(
          rules.tracks.map((track) => ({
            /* Back into the words it was written as, for the same reason the
               criteria below are: reopening a draft should show "Smart
               Contracts" rather than the symbol it was frozen as. */
            id: titleOf(track.id),
            noAwardAllowed: track.noAwardAllowed,
            criteria: track.criteria.map((criterion) => ({
              /* Back into the words it was written as, so reopening a draft
                 shows "Clean Code" rather than the symbol it was frozen as. */
              id: titleOf(criterion.id),
              weightBps: criterion.weightBps,
              description: asCriterionWords(written?.criteria)?.[track.id]?.[criterion.id] ?? "",
            })),
            /* Ranked, because the contract stores the tiers as a flat list
               across every track and the order it returns them in is its own
               business rather than a promise. */
            prizes: rules.tiers
              .filter((tier) => tier.track === track.id)
              .sort((a, b) => a.rank - b.rank)
              .map((tier) => ({ rank: tier.rank, amount: unitsToString(tier.amount) })),
          })),
        );
      }

      if (written !== null) {
        setName(String(written.name ?? ""));
        setTagline(String(written.tagline ?? ""));
        /* Saving writes every one of these back, so one that was not loaded
           would be erased by an edit that never touched it. */
        setDescription(String(written.description ?? ""));
        setLocation(String(written.location ?? ""));
        setLogo(String(written.logo_url ?? ""));
        setBanner(String(written.banner_url ?? ""));
        setTags(Array.isArray(written.tags) ? written.tags.join(", ") : "");
      }

      setLoading(false);
    })();

    return () => {
      live = false;
    };
  }, [editing]);

  /*
    What was typed, kept on this machine until it is signed.

    The form is long, it sits in front of a wallet prompt, and everything on it
    ends up inside one hashed document, so it is not a thing anybody wants to
    fill in twice. A reload used to empty it.

    The browser's own storage rather than a row in our tables: a draft nobody
    has signed is not ours to hold, and holding it would mean a half written
    prize table living on a server before its author decided it was real.

    New hackathons only. An edit reads the frozen rules off the chain, and
    restoring a local copy over them would show somebody rules the contract does
    not hold.
  */
  const kept = `stelhacks.create.draft.${userId}`;
  const [restored, setRestored] = useState(editing !== null);
  const [pending, setPending] = useState<Partial<Kept> | null>(null);

  useEffect(() => {
    if (editing !== null) {
      return;
    }

    try {
      const held = window.localStorage.getItem(kept);

      if (held !== null) {
        const was = JSON.parse(held) as Partial<Kept>;

        /* Offered rather than loaded. Somebody who comes back to start a
           second hackathon should not find the first one's leftovers already
           typed in, and somebody whose wallet prompt failed halfway should be
           able to pick up where they were. Saving waits until they choose, or
           the empty form would overwrite the draft it is offering. */
        const typed =
          (typeof was.name === "string" && was.name.trim().length > 0) ||
          (typeof was.tagline === "string" && was.tagline.trim().length > 0) ||
          (Array.isArray(was.tracks) &&
            was.tracks.some((track) => typeof track?.id === "string" && track.id.trim().length > 0));

        /* A draft holding only the defaults is not worth asking about. */
        if (typed) {
          setPending(was);
          return;
        }
      }
    } catch {
      /* A draft that cannot be read is a draft that is gone. Nothing in here is
         worth failing a page load over. */
    }

    setRestored(true);
  }, [editing, kept]);

  function resume(was: Partial<Kept>) {
    /* Every field checked on the way in. This came from disk, which means
       it could be a draft written by an older build of this form, and a
       shape that no longer matches must read as no draft rather than as a
       form that throws while somebody is looking at it. */
    /* A draft from before lumens were withdrawn as a choice keeps USDC. */
    if (OFFERED_ASSETS.some((offered) => offered.contract === was.asset)) {
      text(was.asset, setAsset);
    }
    text(was.name, setName);
    text(was.tagline, setTagline);
    text(was.description, setDescription);
    text(was.location, setLocation);
    text(was.tags, setTags);
    text(was.logo, setLogo);
    text(was.banner, setBanner);

    if (Array.isArray(was.tracks) && was.tracks.length > 0) {
      setTracks(was.tracks);
    }

    if (Array.isArray(was.judges) && was.judges.length > 0) {
      setJudges(was.judges);
    }

    /* Order only. A draft left on this machine overnight has an opening
       moment in the past through no fault of its own, and throwing it away
       for that would lose everything else somebody typed. */
    if (was.dates !== undefined && disordered(was.dates, null) === null) {
      setDates(was.dates);
    }

    if (typeof was.settlementDelay === "number") {
      setSettlementDelay(Math.min(was.settlementDelay, LONGEST_DELAY_DAYS * 86_400));
    }

    const kept = was.allowance;

    if (typeof kept === "number" && EXTENSION_ALLOWANCES[kept] !== undefined) {
      setAllowance(kept);
    }

    if (was.requires !== undefined) {
      setRequires(was.requires);
    }

    if (typeof was.openRegistration === "boolean") {
      setOpenRegistration(was.openRegistration);
    }

    if (typeof was.aiStandsIn === "boolean") {
      setAiStandsIn(was.aiStandsIn);
    }

    if (typeof was.visibility === "number") {
      setVisibility(asVisibility(was.visibility));
    }

    setPending(null);
    setRestored(true);
  }

  function discard() {
    try {
      window.localStorage.removeItem(kept);
    } catch {
      /* Nothing to remove, or storage refused. Starting fresh works either way. */
    }

    setPending(null);
    setRestored(true);
  }

  useEffect(() => {
    /* Not before the restore has run, or the first render would write the empty
       defaults over the draft it is about to load. */
    if (!restored || editing !== null) {
      return;
    }

    try {
      window.localStorage.setItem(
        kept,
        JSON.stringify({
          asset,
          tracks,
          judges,
          dates,
          settlementDelay,
          allowance,
          requires,
          openRegistration,
          aiStandsIn,
          visibility,
          name,
          tagline,
          description,
          location,
          tags,
          logo,
          banner,
          savedAt: Date.now(),
        } satisfies Kept),
      );
    } catch {
      /* Storage full, or refused by the browser. The form still works; it just
         stops surviving a reload. */
    }
  }, [
    restored,
    editing,
    kept,
    asset,
    tracks,
    judges,
    dates,
    settlementDelay,
    requires,
    openRegistration,
    aiStandsIn,
    visibility,
    name,
    tagline,
    description,
    location,
    tags,
    logo,
    banner,
  ]);

  /* Said as a sentence rather than only greying the button out, because a form
     this long has an off screen reason for being unsubmittable more often than
     not. */
  const outOfOrder = disordered(dates, editing === null ? Math.floor(Date.now() / 1000) : null);

  /* Two names that reduce to one symbol are one track as far as the contract
     is concerned, and the prize table built from them would carry the same
     position twice. Caught here rather than at the lock, where the refusal
     arrives after a deployment and a signature. */
  const collides = new Set(priced.map((track) => track.id)).size !== priced.length;

  /*
    Everything still missing, and the step it is on.

    A button that is only greyed out leaves somebody hunting through four steps
    for the reason. Whatever refuses the creation is a line here instead, and a
    judge whose address is mistyped is one of them: it used to be dropped
    quietly and the hackathon created without that judge.
  */
  const typedJudges = judges.map((judge) => judge.trim()).filter((judge) => judge.length > 0);
  const gaps: { step: number; what: string }[] = [
    ...(name.trim().length === 0 ? [{ step: 0, what: "Hackathon name" }] : []),
    ...tracks.flatMap((track, index) =>
      missingFrom(track).map((what) => ({
        step: 1,
        what: tracks.length === 1 ? what : `Track ${index + 1}: ${what}`,
      })),
    ),
    ...(collides ? [{ step: 1, what: "Two tracks share a name" }] : []),
    /* No rate, no creation. Guessing one would write a prize table that pays a
       number nobody agreed to, into a document that cannot be corrected. */
    ...(priceOfOne === null || asset.length !== 56 ? [{ step: 1, what: "The prize currency could not be read" }] : []),
    ...(outOfOrder !== null ? [{ step: 2, what: outOfOrder }] : []),
    ...(typedJudges.length === 0
      ? [{ step: 2, what: "At least one judge" }]
      : typedJudges.every(isAccountAddress)
        ? []
        : [{ step: 2, what: "A judge address is not valid" }]),
  ];

  /* Not while the extension is pointed somewhere else. Both signatures would be
     refused by the wallet itself, and the refusal arrives looking like a fault
     in this form rather than a setting in theirs. */
  const ready = platformFee !== null && wallet !== null && wrongNetwork === null && gaps.length === 0;

  function open(next: number) {
    setStep(next);
    window.scrollTo({ top: 0 });
  }

  async function create() {
    /* The fee is checked here as well as in `ready`, because this is the guard
       that makes the draft below well typed rather than the one that greys out
       a button. */
    if (wallet === null || platformFee === null) {
      return;
    }

    setBusy(true);
    setResult(null);

    /* Local wall clock in, seconds since the epoch out. The organizer picked
       these against their own clock and the contract keeps time in UTC, so the
       conversion happens once, here, rather than at five call sites. */
    const opensAt = secondsAt(dates.opens);

    const draft: Draft = {
      metadataHash: await criteriaDigest(wordsOf(priced)),
      prizeAsset: asset,
      /* The converted table, never the typed one. The contract has no notion of
         a dollar and would read 3000 as three thousand lumens. */
      tracks: priced,
      judges: typedJudges.map((address) => ({ address, tracks: [] })),
      judgeQuorum: 1,
      aiStandsIn,
      /* Judges alone decide. The contract can still give the crowd a share,
         but the ballot behind it is withdrawn until it lets a voter score
         every project on the criteria and refuses a vote for their own team;
         see the roadmap's deferred table. */
      communityBps: 0,
      visibility,
      schedule: {
        registrationOpensAt: opensAt,
        registrationClosesAt: secondsAt(dates.registrationCloses),
        submissionOpensAt: opensAt,
        submissionClosesAt: secondsAt(dates.submissionCloses),
        screeningClosesAt: screeningAfter(secondsAt(dates.submissionCloses)),
        judgingClosesAt: secondsAt(dates.judgingCloses),
      },
      /* One person, one project. The contract can allow more and says so in the
         constitution either way, but the default is the rule most events mean
         and the one somebody would be surprised to find switched off. */
      requires,
      openRegistration,
      multiTeamAllowed: false,
      maxTeamSize: 5,
      settlementDelay,
      extensions: {
        times: EXTENSION_ALLOWANCES[allowance]!.times,
        seconds: EXTENSION_ALLOWANCES[allowance]!.seconds,
      },
      platformFee,
      /* Whether anybody else may put money into these prizes. Frozen with the
         rest, so this is the last moment it can be decided at all. */
      sponsorship: {
        ...OPEN_TO_SPONSORS,
        topUps: sponsorship !== "closed",
        /* Two rather than one, because a sponsor who is welcome at all is
           rarely the only one, and the allowance cannot be raised afterwards
           any more than it can be lowered. */
        maxNewTracks: sponsorship === "categories" ? 2 : 0,
      },
    };

    /*
      Editing an existing draft replaces its rules in place.

      One signature rather than three, no deployment, and the same hackathon at
      the same address afterwards. The contract refuses this once the rules are
      locked, which is what keeps the edit path from being a way around the
      freeze rather than something the freeze has to be defended from here.
    */
    if (editing !== null) {
      const outcome = await send(
        editing,
        "configure",
        (await configureArgs(wallet.address, draft)).map((value) => ({ value })),
        wallet.address,
      );

      setResult(outcome);
      setBusy(false);

      if (!outcome.ok) {
        return;
      }

      await describe(editing);
      router.push(`/manage/${editing}`);

      return;
    }

    /* The organizer is the connected wallet, not the signed in account. The
       contract knows nothing about an email address; what it records as the
       organizer is the address that will later lock the rules and move the
       phase. */
    const args = await createArgs(wallet.address, draft);

    /*
      Two signatures, in this order, because the second needs the first.

      The instance is deployed empty: `create` is an ordinary entry point rather
      than a constructor, so passing the constitution to the deployment would
      fail inside the wasm with a missing value. The same shape the vault has,
      and for the same reason.
    */
    const built = await deploy(CORE_WASM, [], wallet.address);

    if (!built.ok || built.contractId === undefined) {
      setResult(built.ok ? { ok: false, why: "the contract deployed but did not report its address", refused: false } : built);
      setBusy(false);
      return;
    }

    const contractId = built.contractId;

    const outcome = await send(
      contractId,
      "create",
      args.map((value) => ({ value })),
      wallet.address,
    );

    setResult(outcome);
    setBusy(false);

    if (!outcome.ok) {
      return;
    }

    /* The look is written after the contract exists, because the handler that
       takes it asks the chain who the organizer is and there is nobody to ask
       about until then. A failure here does not undo the hackathon: the rules
       are on chain and the description can be written again.

       It is reported, though. This used to be swallowed whole, and a hackathon
       whose name never saved is invisible: no row means no listing, no title on
       the panel, and nothing for the judging page to find. Silence turned a
       recoverable miss into an event that looked broken everywhere at once. */
    const described = await describe(contractId);

    if (!described) {
      /* Stopped here rather than carried on. The hackathon exists and pressing
         the button again would make a second one, so the button is replaced by
         the way into the panel and the draft on this machine is left alone: the
         name that failed to save is still in it. */
      setMade(contractId);

      return;
    }

    /* The rules are on chain now, so the copy on this machine is a stale answer
       to a question already settled. Left behind, it would reappear in the form
       the next time somebody came to create their second hackathon. */
    try {
      window.localStorage.removeItem(kept);
    } catch {
      /* Nothing to do, and nothing lost: the hackathon exists either way. */
    }

    /* Straight on to the one thing left, rather than a page that says "done"
       and leaves somebody wondering what happens now. The hackathon exists and
       is a draft; opening it is its own page and its own signature. */
    router.push(`/manage/${contractId}/open`);
  }

  /**
   * Hand the presentation columns over, signing only if we have to.
   *
   * The handler takes either a signature over its challenge or a wallet already
   * linked to this account, because a link is a signature it checked and kept.
   * Almost every organizer has linked theirs — it is how the account page shows
   * their events — so the usual path is no prompt at all.
   *
   * This was a third wallet prompt on top of the two that create the hackathon,
   * and it arrived after the work was done, asking to sign a line of text
   * nobody could read. Asking first and signing only on a refusal keeps the
   * proof exactly as strong and costs nothing when it is already held.
   */
  async function describe(contractId: string): Promise<boolean> {
    if (wallet === null) {
      return false;
    }

    const account = await accountId();

    if (account === null) {
      return false;
    }

    if (await send(null)) {
      return true;
    }

    const issuedAt = Math.floor(Date.now() / 1000);
    const message = `stelhacks.v1.metadata:${contractId}:${account}:${issuedAt}`;
    const signature = await proveAddressHex(wallet.address, message).catch(() => null);

    return signature === null ? false : await send({ issuedAt, signature });

    async function send(proof: { issuedAt: number; signature: string } | null): Promise<boolean> {
      const written = await fetch("/api/hackathon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contract: contractId,
          ...(proof ?? {}),
          name: name.trim(),
          tagline: tagline.trim(),
          description: description.trim(),
          location: location.trim(),
          logo_url: logo.trim(),
          banner_url: banner.trim(),
          criteria: wordsOf(priced),
          /* The field writes them with a hash because that is how everyone
             writes a tag, so the hash has to come off here. Stored with it, the
             same tag typed both ways would be two tags and the filter list on
             the listing would show both. */
          tags: tags
            .split(",")
            .map((tag) => tag.trim().replace(/^#+/, "").trim().toLowerCase())
            .filter((tag) => tag.length > 0)
            .slice(0, 8),
        }),
      }).catch(() => null);

      return written !== null && written.ok;
    }
  }

  if (!known) {
    return <p className="label text-ink-faint">Checking your wallet</p>;
  }

  if (loading) {
    return <p className="label text-ink-faint">Reading the draft</p>;
  }

  if (wallet === null) {
    return (
      <p className="max-w-[38rem] text-[1rem] leading-relaxed text-ink-soft">
        Connect your wallet to continue. It becomes the organizer of this hackathon.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {pending !== null && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[1.25rem] bg-signal/20 p-6 ring-1 ring-inset ring-signal-deep sm:px-8">
          <div className="grid gap-1">
            <p className="text-[1.125rem] font-semibold text-ink">You have an unfinished draft</p>

            <p className="text-[0.9375rem] text-ink-soft">
              {typeof pending.name === "string" && pending.name.trim().length > 0
                ? pending.name.trim()
                : "Untitled hackathon"}
              {typeof pending.savedAt === "number" &&
                `, last saved ${new Date(pending.savedAt).toLocaleString(undefined, {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}`}
            </p>
          </div>

          <div className="flex gap-2">
            <Button onClick={() => resume(pending)}>Continue draft</Button>

            <button
              type="button"
              onClick={discard}
              className="h-11 rounded-full px-5 text-[0.9375rem] text-ink ring-1 ring-inset ring-rule-strong transition-colors duration-150 ease-settle hover:bg-paper"
            >
              Start new
            </button>
          </div>
        </div>
      )}

      <ol className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {STEPS.map((title, index) => {
          const done = gaps.every((gap) => gap.step !== index);

          return (
            <li key={title} className="shrink-0">
              <button
                type="button"
                onClick={() => open(index)}
                aria-current={index === step ? "step" : undefined}
                className={`flex h-10 items-center gap-2 rounded-full px-4 text-[0.9375rem] font-semibold transition-colors duration-150 ease-settle ${
                  index === step
                    ? "bg-ink text-paper"
                    : "text-ink-soft ring-1 ring-inset ring-rule hover:bg-paper-sunk"
                }`}
              >
                <span className="tabular">{index + 1}</span>
                {title}
                {done && <span aria-label="Complete" className={index === step ? "" : "text-verified"}>✓</span>}
              </button>
            </li>
          );
        })}
      </ol>

      {step === 0 && (
        <Columns>
          <div className="grid content-start gap-5">
            <Field label="Hackathon name" value={name} onChange={setName} placeholder="Open House" />
            <Field label="Location" value={location} onChange={setLocation} placeholder="Virtual" />

            {/* "Tagline" is a word from a brand deck. What it is asking for is
                the sentence under the name on a card, so it says that. */}
            <Field
              label="Short description"
              value={tagline}
              onChange={setTagline}
              placeholder="Build payments that settle in five seconds"
            />

            <TagField value={tags} onChange={setTags} />
          </div>

          <div className="grid content-start gap-5">
            <label className="grid gap-2">
              <span className="label text-[0.875rem] text-ink">Full description</span>

              <textarea
                value={description}
                rows={6}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What the event is, who it is for and what to build."
                className="w-full resize-y rounded-[0.625rem] bg-paper px-4 py-3 text-[1rem] leading-relaxed text-ink ring-1 ring-inset ring-rule outline-none transition-shadow duration-150 ease-settle focus:ring-2 focus:ring-ink"
              />
            </label>

            {/* Files rather than links: an organizer has a picture on their
                laptop, not an address for it. The banner gets the wider column
                because its frame is four times as wide as it is tall. */}
            <div className="grid gap-5 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <ImagePicker label="Logo" shape="logo" userId={userId} value={logo} onChange={setLogo} />
              <ImagePicker label="Banner" shape="banner" userId={userId} value={banner} onChange={setBanner} />
            </div>
          </div>
        </Columns>
      )}

      {step === 1 && (
        <div className="space-y-4">
          {tracks.map((track, index) => (
            <TrackForm
              key={index}
              track={track}
              index={index}
              code={assetCode}
              price={priceOfOne}
              usd={quote}
              inTokens={inTokens}
              removable={tracks.length > 1}
              onChange={(next) => setTracks(tracks.map((t, i) => (i === index ? next : t)))}
              onRemove={() => setTracks(tracks.filter((_, i) => i !== index))}
            />
          ))}

          <Add onClick={() => setTracks([...tracks, blankTrack()])}>Add a track</Add>
        </div>
      )}

      {step === 2 && (
        <Columns>
          <div>
            <Heading>Dates</Heading>

            <div className="mt-3 divide-y divide-rule">
              <Moment
                label="Hackathon starts"
                value={dates.opens}
                onChange={(v) => setDates(withStart(dates, v))}
              />

              <Moment
                label="Registration closes"
                value={dates.registrationCloses}
                onChange={(v) => setDates({ ...dates, registrationCloses: v })}
              />

              <Moment
                label="Submissions close"
                value={dates.submissionCloses}
                onChange={(v) => setDates(withSubmission(dates, v))}
              />

              <Moment
                label="Judging ends"
                value={dates.judgingCloses}
                onChange={(v) => setDates({ ...dates, judgingCloses: v })}
              />
            </div>

            {outOfOrder !== null ? (
              <p role="alert" className="mt-3 text-[0.9375rem] text-broken">
                {outOfOrder}
              </p>
            ) : (
              <p className="mt-3 text-[0.875rem] text-ink-soft">
                Your time zone: {offsetOf(Intl.DateTimeFormat().resolvedOptions().timeZone, secondsAt(dates.opens))}
              </p>
            )}
          </div>

          <div>
            <Heading>Judges</Heading>

            <div className="mt-3 space-y-4">
              {judges.map((judge, index) => (
                <div key={index} className="flex items-end gap-3">
                  <div className="min-w-0 flex-1">
                    <Field
                      label={`Judge ${index + 1} wallet address`}
                      value={judge}
                      onChange={(next) => setJudges(judges.map((j, i) => (i === index ? next : j)))}
                      placeholder="G…"
                      mono
                      valid={judge.trim().length === 0 ? null : isAccountAddress(judge.trim())}
                    />
                  </div>

                  {judges.length > 1 && (
                    <Remove onClick={() => setJudges(judges.filter((_, i) => i !== index))} />
                  )}
                </div>
              ))}

              <Add onClick={() => setJudges([...judges, ""])}>Add a judge</Add>
            </div>

            {/* Frozen with the rules and shown to every entrant, because it
                changes who decides: a model in an empty seat is fine if the
                event said so before anybody entered, and not otherwise. */}
            <label className="mt-6 flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={aiStandsIn}
                onChange={(event) => setAiStandsIn(event.target.checked)}
                className="mt-1 h-4 w-4 accent-ink"
              />

              <span className="text-[1rem] text-ink">
                If a judge does not score a project, use the AI review&rsquo;s score
              </span>
            </label>

            {/* Said while the box is unticked, not discovered at the end.
                Without a stand in, a project ranks only on the cards judges
                actually sign, and the contract has no other way to place it. */}
            {!aiStandsIn && (
              <p role="alert" className="mt-3 text-[0.9375rem] leading-relaxed text-broken">
                Projects your judges do not score will not be ranked. If no judge
                scores, no prize is awarded.
              </p>
            )}

            {/* The scorecards are what gets sealed, which is why the seal
                closes the judges. */}
            <SubRosaSeal className="mt-6" />
          </div>
        </Columns>
      )}

      {step === 3 && (
        <Columns>
          <div className="grid content-start gap-7">
            <Pick
              title="Who can join"
              value={openRegistration}
              onChange={setOpenRegistration}
              options={[
                { value: false, label: "Approval required", detail: "You approve each participant." },
                { value: true, label: "Everyone", detail: "Anyone who registers is in." },
              ]}
            />

            <Pick
              title="Who can see projects"
              value={visibility}
              onChange={setVisibility}
              options={[
                { value: 0, label: "Public", detail: "Anyone, without an account." },
                { value: 1, label: "Participants", detail: "Approved participants, organizers and judges." },
                { value: 2, label: "Private", detail: "Only organizers and judges." },
              ]}
            />

            <Pick
              title="Sponsors"
              value={sponsorship}
              onChange={setSponsorship}
              options={[
                { value: "money", label: "Can add prizes", detail: "Anyone can add money to a prize." },
                { value: "categories", label: "Prizes and tracks", detail: "They can also propose up to two tracks." },
                { value: "closed", label: "Closed", detail: "Only the prizes you fund." },
              ]}
            />
          </div>

          <div className="grid content-start gap-7">
            <div>
              <Heading>What a project must include</Heading>

              {/* Named the way the submission form names each field. */}
              <div className="mt-3 divide-y divide-rule">
                {REQUIRED_FIELDS.map(({ field, label }) => (
                  <Requirement
                    key={field}
                    label={label}
                    rule={requires[field]}
                    onChange={(next) => setRequires({ ...requires, [field]: next })}
                  />
                ))}
              </div>
            </div>

            {/* A duration rather than a moment, because it is counted from the
                ranking and nobody knows when that will be until it happens. */}
            <div>
              <Pick
                title="When prizes are paid"
                value={settlementDelay > 0}
                onChange={(later) => setSettlementDelay(later ? 86_400 : 0)}
                options={[
                  { value: false, label: "Right away", detail: "As soon as the ranking is final." },
                  {
                    value: true,
                    label: "After a few days",
                    detail: `Time to catch a mistake before the money leaves. At most ${LONGEST_DELAY_DAYS} days.`,
                  },
                ]}
              />

              {settlementDelay > 0 && (
                <label className="mt-3 flex items-center gap-3 text-[1rem] text-ink">
                  <input
                    type="number"
                    min={1}
                    max={LONGEST_DELAY_DAYS}
                    value={Number((settlementDelay / 86_400).toFixed(2))}
                    onChange={(event) =>
                      setSettlementDelay(
                        Math.min(LONGEST_DELAY_DAYS, Math.max(1, Math.round(Number(event.target.value)))) * 86_400,
                      )
                    }
                    className="tabular h-11 w-20 rounded-[0.625rem] bg-paper px-3 text-center text-[1rem] text-ink ring-1 ring-inset ring-rule outline-none focus:ring-2 focus:ring-ink"
                  />
                  days after the ranking
                </label>
              )}
            </div>
          </div>
        </Columns>
      )}

      {/* Only on the last step, where creating is the next thing to do. Earlier
          it would be a list of everything nobody has got to yet. */}
      {step === STEPS.length - 1 && gaps.length > 0 && (
        <div className="rounded-[1rem] bg-signal/15 px-5 py-4 ring-1 ring-inset ring-signal-deep">
          <p className="text-[1rem] font-semibold text-ink">Still missing</p>

          <ul className="mt-2 flex flex-wrap gap-2">
            {gaps.map((gap) => (
              <li key={`${gap.step}${gap.what}`}>
                <button
                  type="button"
                  onClick={() => open(gap.step)}
                  className="rounded-full bg-paper px-3.5 py-1.5 text-left text-[0.875rem] text-ink ring-1 ring-inset ring-rule transition-colors duration-150 ease-settle hover:ring-ink"
                >
                  {gap.what}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/*
        What the vault will have to hold, in view on every step.

        The prizes, the cut on top of them and the sum somebody actually
        deposits only mean anything together, and they are the figures this form
        commits money to. The fee is shown at zero too, because "Free" is
        otherwise indistinguishable from a line somebody forgot.
      */}
      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-[1.25rem] bg-paper px-6 py-4 shadow-[0_12px_32px_-16px_rgba(0,0,0,0.35)] ring-1 ring-rule-strong">
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <Sum name="Prizes" figure={figure(total)} />
          <Sum
            name={feeBps === 0 ? "Platform fee" : `Platform fee ${feeBps / 100}%`}
            figure={feeBps === 0 ? "Free" : figure(fee)}
          />
          <Sum name="Your deposit" figure={figure(deposit)} strong />
        </dl>

        <div className="ml-auto flex items-center gap-2">
          {step > 0 && made === null && (
            <Button intent="quiet" onClick={() => open(step - 1)}>
              Back
            </Button>
          )}

          {made !== null ? (
            <ButtonLink href={`/manage/${made}/open`}>Carry on</ButtonLink>
          ) : step < STEPS.length - 1 ? (
            <Button onClick={() => open(step + 1)}>Next</Button>
          ) : (
            <Button disabled={!ready || busy} onClick={() => void create()}>
              {busy ? "Signing" : inTokens ? "Save the changes" : "Create the hackathon"}
            </Button>
          )}
        </div>

        {made !== null && (
          <p className="w-full text-[0.9375rem] leading-relaxed text-broken">
            The hackathon was created, but its name and artwork did not save. Add
            them again from the panel.
          </p>
        )}

        {wrongNetwork !== null && (
          <p className="w-full text-[0.9375rem] text-broken">Your wallet is on another network. Switch it to continue.</p>
        )}
      </div>

      {/* Only the refusals. "Created." was a line that appeared for the instant
          before the page moved on. */}
      <Failure why={result !== null && !result.ok ? result.why : null} />
    </div>
  );
}

function TrackForm({
  track,
  index,
  code,
  price,
  usd,
  inTokens,
  removable,
  onChange,
  onRemove,
}: {
  track: Track;
  index: number;
  /** The ticker picked above, printed beside every amount. Empty until then. */
  code: string;
  /** What the boxes below are divided by to reach the token. One in edit mode. */
  price: number | null;
  /** What one token costs in dollars, for the line under each box. */
  usd: number | null;
  /** Whether the boxes below are token amounts rather than dollars. */
  inTokens: boolean;
  removable: boolean;
  onChange: (next: Track) => void;
  onRemove: () => void;
}) {
  const weight = track.criteria.reduce((sum, c) => sum + c.weightBps, 0);
  const balanced = weight === WEIGHT_TOTAL_BPS;

  return (
    <section className="rounded-[1.25rem] bg-paper p-6 ring-1 ring-rule sm:p-8">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0 flex-1 max-w-[24rem]">
          {/* Typed as words, the way criteria already are.

              This used to lowercase and underscore every keystroke, so
              somebody typing "Smart Contracts" watched it turn into
              "smart_contracts" under their hands and every page afterwards
              printed it that way. What the contract needs is a symbol and
              what a person writes is a name; `symbolOf` turns one into the
              other at the moment the constitution is built, and `titleOf`
              turns it back wherever it is shown. */}
          <Field
            label={`Track ${index + 1} name`}
            value={track.id}
            onChange={(id) => onChange({ ...track, id: id.slice(0, 40) })}
            placeholder="Smart Contracts"
            /* The symbol shown rather than promised. A `Symbol` holds no
               capitals and no spaces, so "DeFi" is stored as `defi` and comes
               back as "Defi" — small, but it is the sort of thing somebody
               should find out here rather than on their own event page after
               the rules are frozen. */
          />
        </div>

        {removable && <Remove onClick={onRemove} />}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-12">
        <div>
          <p className="label text-[0.875rem] text-ink">Prizes</p>

          <div className="mt-3 space-y-2">
            {track.prizes.map((prize, at) => {
              /* The same amount in the other unit, under the box rather than
                 replacing what was typed. What somebody entered stays theirs;
                 this is what it comes to, and which way round that runs is the
                 only thing the two modes disagree about. */
              const other = inTokens
                ? usd === null
                  ? ""
                  : `$${dollarsOf(toSmallestUnit(prize.amount), usd)}`
                : (() => {
                    const converted = inAsset(prize.amount, price);
                    return converted.length === 0 || code.length === 0
                      ? ""
                      : `${format(toSmallestUnit(converted))} ${code}`;
                  })();

              return (
                <div key={prize.rank}>
                  <div className="flex items-center gap-3">
                    <span className="label w-12 text-ink-faint">{ordinal(prize.rank)}</span>

                    <div className="rounded-[0.625rem] flex h-10 flex-1 items-center bg-paper ring-1 ring-inset ring-rule transition-shadow duration-150 ease-settle focus-within:ring-ink">
                      {!inTokens && <span className="label pl-3 text-ink-faint">$</span>}

                      <input
                        value={prize.amount}
                        onChange={(event) =>
                          onChange({
                            ...track,
                            prizes: track.prizes.map((p, i) =>
                              i === at
                                ? { ...p, amount: event.target.value.replace(/[^0-9.]/g, "") }
                                : p,
                            ),
                          })
                        }
                        inputMode="decimal"
                        placeholder="0"
                        className="tabular h-full min-w-0 flex-1 bg-transparent px-2.5 text-[1rem] text-ink outline-none"
                      />

                      {inTokens && code.length > 0 && (
                        <span className="label pr-3 text-ink-faint">{code}</span>
                      )}
                    </div>

                    {track.prizes.length > 1 && (
                      <Remove
                        onClick={() =>
                          onChange({
                            ...track,
                            prizes: track.prizes
                              .filter((_, i) => i !== at)
                              .map((p, i) => ({ ...p, rank: i + 1 })),
                          })
                        }
                      />
                    )}
                  </div>

                  {other.length > 0 && (
                    <p className="tabular mt-1 pl-[3.75rem] text-[0.8125rem] text-ink-faint">
                      {other}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() =>
              onChange({
                ...track,
                prizes: [...track.prizes, { rank: track.prizes.length + 1, amount: "" }],
              })
            }
            className="label mt-3 text-ink-soft transition-colors duration-150 ease-settle hover:text-ink"
          >
            + add a place
          </button>
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <p className="label text-[0.875rem] text-ink">Scoring</p>

            {/* The weights have to add up exactly or the contract refuses the
                whole constitution. Saying so as it happens is the difference
                between fixing one number and rereading a rejected form. */}
            {/* What is left rather than only what is spent. Since the boxes
                cannot be pushed over a hundred, the only state worth naming is
                the shortfall, and naming it saves counting the column. */}
            <p className={`label ${balanced ? "text-verified" : "text-ink-faint"}`}>
              {(weight / 100).toFixed(0)}%
              {!balanced && ` · ${((WEIGHT_TOTAL_BPS - weight) / 100).toFixed(0)} left`}
            </p>
          </div>

          <div className="mt-3 space-y-2">
            {track.criteria.map((criterion, at) => (
              <div key={at} className="grid gap-2 border-b border-rule/60 pb-4 last:border-b-0">
              <div className="flex items-center gap-3">
                {/* Taken as written. The field used to rewrite every keystroke
                    into the contract's shape, so somebody typing "Clean Code"
                    watched it become `clean_code` under their hands. The
                    conversion happens once, where the constitution is built,
                    and what is shown back everywhere else is the phrase. */}
                <input
                  value={criterion.id}
                  onChange={(event) =>
                    onChange({
                      ...track,
                      criteria: track.criteria.map((c, i) =>
                        i === at ? { ...c, id: event.target.value.slice(0, 40) } : c,
                      ),
                    })
                  }
                  placeholder="Impact"
                  className="rounded-[0.625rem] h-10 min-w-0 flex-1 bg-paper px-3 text-[1rem] text-ink ring-1 ring-inset ring-rule outline-none transition-shadow duration-150 ease-settle focus:ring-ink"
                />

                {/* Held to what is left rather than accepted and complained
                    about afterwards. The weights are the one field the contract
                    refuses the whole constitution over, and a box that took
                    4060 and printed it back as a percentage was inviting
                    somebody to fill the form in around an impossible number. */}
                <input
                  value={criterion.weightBps === 0 ? "" : String(criterion.weightBps / 100)}
                  onChange={(event) =>
                    onChange({
                      ...track,
                      criteria: track.criteria.map((c, i) =>
                        i === at ? { ...c, weightBps: within(event.target.value, track, at) } : c,
                      ),
                    })
                  }
                  inputMode="numeric"
                  placeholder="0"
                  className="rounded-[0.625rem] tabular h-10 w-16 bg-paper px-3 text-center text-[1rem] text-ink ring-1 ring-inset ring-rule outline-none transition-shadow duration-150 ease-settle focus:ring-ink"
                />

                {track.criteria.length > 1 && (
                  <Remove
                    onClick={() =>
                      onChange({ ...track, criteria: track.criteria.filter((_, i) => i !== at) })
                    }
                  />
                )}
              </div>

              {/* What a judge and the AI review are actually scoring. A name
                  alone reads differently to every judge: "Impact" is reach to
                  one and revenue to another, and the AI is handed nothing but
                  this text to tell them apart. Frozen with the rules. */}
              <textarea
                value={criterion.description ?? ""}
                onChange={(event) =>
                  onChange({
                    ...track,
                    criteria: track.criteria.map((c, i) =>
                      i === at
                        ? { ...c, description: event.target.value.slice(0, DESCRIPTION_LIMIT) }
                        : c,
                    ),
                  })
                }
                rows={1}
                placeholder="What judges look for"
                className="rounded-[0.625rem] w-full resize-y bg-paper px-3 py-2 text-[0.9375rem] leading-relaxed text-ink ring-1 ring-inset ring-rule outline-none transition-shadow duration-150 ease-settle placeholder:text-ink-faint focus:ring-ink"
              />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onChange({
                ...track,
                criteria: [...track.criteria, { id: "", weightBps: 0, description: "" }],
              })
            }
            className="label mt-3 text-ink-soft transition-colors duration-150 ease-settle hover:text-ink"
          >
            + add a criterion
          </button>

          {/* A hairline that fills as the weights approach a hundred. It is the
              only moving thing on the page and it moves for the one number that
              silently invalidates everything else. */}
          <div className="mt-4 h-px w-full bg-rule">
            <div
              className={`h-px transition-[width,background-color] duration-300 ease-settle ${
                balanced ? "bg-verified" : "bg-ink-faint"
              }`}
              style={{ width: `${Math.min(100, weight / 100)}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/** One step, as a card of two columns that stack where there is no room. */
function Columns({ children }: { children: React.ReactNode }) {
  return (
    <section className="grid gap-8 rounded-[1.25rem] bg-paper p-6 ring-1 ring-rule sm:p-8 lg:grid-cols-2 lg:gap-12">
      {children}
    </section>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[1.125rem] font-bold text-ink">{children}</h2>;
}

function Add({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 items-center gap-2 rounded-full px-4 text-[0.9375rem] font-semibold text-ink ring-1 ring-inset ring-rule transition-colors duration-150 ease-settle hover:bg-paper-sunk"
    >
      <span aria-hidden className="text-[1.0625rem] leading-none">+</span>
      {children}
    </button>
  );
}

/* On a phone only the deposit is shown: three figures over the buttons covered a
   third of the screen, and the deposit is the one that is paid. */
function Sum({ name, figure, strong = false }: { name: string; figure: string; strong?: boolean }) {
  return (
    <div className={strong ? "" : "hidden sm:block"}>
      <dt className="text-[0.8125rem] text-ink-soft">{name}</dt>
      <dd className={`tabular text-[1.0625rem] text-ink ${strong ? "font-bold" : ""}`}>{figure}</dd>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  mono = false,
  valid = null,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  mono?: boolean;
  /** Whether what was typed checks out. Null says nothing, for an empty field. */
  valid?: boolean | null;
}) {
  return (
    <label className="grid gap-2">
      {/* Ink rather than the faint grey these used to be. A label is the
          question and the grey text inside the box is an example answer; when
          both were the same weight the form read as a column of grey with no
          indication which parts somebody was meant to supply. */}
      <span className="label text-[0.875rem] text-ink">{label}</span>

      {/* Not trimmed here. Trimming on every keystroke eats the space the moment
          it is typed, so "Stellar Türkiye" can only ever be entered as
          "StellarTürkiye" and the field looks broken rather than strict. What
          gets saved is trimmed at submit, which is where it belongs: a value is
          tidied when it is committed, not while somebody is still typing it. */}
      <span className="relative">
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          aria-invalid={valid === false}
          className={`h-12 w-full rounded-[0.625rem] bg-paper px-4 text-[1.0625rem] text-ink ring-1 ring-inset outline-none transition-shadow duration-150 ease-settle focus:ring-2 ${
            valid === true
              ? "pr-12 ring-verified focus:ring-verified"
              : valid === false
                ? "pr-12 ring-broken focus:ring-broken"
                : "ring-rule focus:ring-ink"
          } ${mono ? "tabular text-[0.9375rem]" : ""}`}
        />

        {valid === true && (
          <span
            aria-label="Valid address"
            className="absolute right-3.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-verified text-paper"
          >
            <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3.5 8.5l3 3 6-7" />
            </svg>
          </span>
        )}
      </span>

      {valid === false && (
        <span className="text-[0.875rem] text-broken">This is not a valid Stellar address.</span>
      )}
    </label>
  );
}

/**
 * One point in the schedule: what it is on the left, when it is on the right.
 *
 * A native datetime input rather than a written one. It is the only control
 * here that every platform already renders in the reader's own locale, and a
 * picker we wrote would be a second opinion about what the fourth of the month
 * at six means.
 */
function Moment({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <label className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
      <span className="text-[1rem] text-ink">{label}</span>

      <input
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="tabular h-11 w-[16.5rem] max-w-full rounded-[0.625rem] bg-paper px-3.5 text-[1rem] text-ink ring-1 ring-inset ring-rule outline-none transition-shadow duration-150 ease-settle focus:ring-2 focus:ring-ink"
      />
    </label>
  );
}

function Remove({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Remove"
      className="grid size-10 shrink-0 place-items-center text-ink-faint transition-colors duration-150 ease-settle hover:text-broken"
    >
      <span aria-hidden className="text-[1.1875rem] leading-none">×</span>
    </button>
  );
}

/**
 * Which signed in account this is, from the browser's own session.
 *
 * Read here rather than passed in, because the challenge has to name the
 * account the server will check it against and the server takes that from the
 * cookie rather than from anything the page sends.
 */
async function accountId(): Promise<string | null> {
  const { browserClient } = await import("../../lib/supabase/client");
  const db = browserClient();

  if (db === null) {
    return null;
  }

  const { data } = await db.auth.getUser();

  return data.user?.id ?? null;
}

/**
 * How far the schedule may slip, as choices rather than as a number to type.
 *
 * This is a promise to everybody who enters rather than a convenience for the
 * person running the event: it is hashed into the rules before anybody applies,
 * so a team knows up front that the build deadline can move by at most this
 * much. That is why the generous end is not the default. An event whose
 * announced dates can each slide a month has announced very little.
 *
 * The count and the budget travel together because the contract spends both,
 * and it refuses a document that allows moves worth no time at all.
 */
const EXTENSION_ALLOWANCES = [
  { times: 0, seconds: 0, label: "Not at all. The announced dates are final" },
  { times: 1, seconds: 2 * 86_400, label: "Once, by up to two days" },
  { times: 2, seconds: 7 * 86_400, label: "Twice, by up to a week in total" },
  { times: 3, seconds: 30 * 86_400, label: "Three times, by up to a month in total" },
] as const;

/**
 * Which of the offered allowances a stored document is closest to.
 *
 * The rules hold two arbitrary numbers and this form offers four pairs, so a
 * hackathon configured by something other than this page — or by an older
 * version of it — has to land somewhere. The nearest budget wins, and a
 * document that allows no movement lands on the choice that says so.
 */
function closestAllowance(held: { times: number; seconds: number }): number {
  if (held.times === 0 || held.seconds === 0) {
    return 0;
  }

  let nearest = 1;

  EXTENSION_ALLOWANCES.forEach((choice, index) => {
    const nearer =
      Math.abs(choice.seconds - held.seconds) <
      Math.abs(EXTENSION_ALLOWANCES[nearest]!.seconds - held.seconds);

    if (index > 0 && nearer) {
      nearest = index;
    }
  });

  return nearest;
}

/**
 * The longest wait between the ranking and the first payment, in days.
 *
 * The contract's own cap, `MAX_SETTLEMENT_SAFETY_WINDOW`. Three days used to be
 * on offer here and every hackathon that picked it was refused at creation.
 */
const LONGEST_DELAY_DAYS = 2;

/**
 * The dates the form opens on: the application's, or today and the usual gaps.
 *
 * Computed lazily rather than at module load, and safe from a hydration
 * mismatch because the form does not render until the wallet has been checked
 * on the client.
 */
function startingDates(suggested: Suggestion | null): Dates {
  const now = Math.floor(Date.now() / 1000);

  if (suggested === null || suggested.startsAt === null || suggested.startsAt < now) {
    return suggestedFrom(momentAt(now));
  }

  const dates = suggestedFrom(momentAt(suggested.startsAt));

  if (suggested.endsAt === null || suggested.endsAt <= suggested.startsAt) {
    return dates;
  }

  /* A week to judge from the announced end, the same gap the suggestion has. */
  return {
    ...withSubmission(dates, momentAt(suggested.endsAt)),
    judgingCloses: momentAt(suggested.endsAt + 7 * 86_400),
  };
}

/**
 * A typed weight, in basis points, held inside what the track has left.
 *
 * Clamped rather than validated. A rubric has to total exactly ten thousand
 * basis points or the contract refuses the constitution, so the room a
 * criterion has is a hundred per cent minus whatever its neighbours already
 * take, and typing past that can only ever produce a form that will be
 * rejected.
 */
function within(typed: string, track: Track, at: number): number {
  const asked = Math.round(Number(typed.replace(/[^0-9.]/g, "") || 0) * 100);

  if (!Number.isFinite(asked)) {
    return 0;
  }

  const others = track.criteria.reduce(
    (sum, criterion, i) => (i === at ? sum : sum + criterion.weightBps),
    0,
  );

  return Math.max(0, Math.min(WEIGHT_TOTAL_BPS - others, asked));
}

/** What the form keeps on this machine between one visit and the next. */
interface Kept {
  asset: string;
  tracks: Track[];
  judges: string[];
  dates: Dates;
  settlementDelay: number;
  /** An index into `EXTENSION_ALLOWANCES`, not the values themselves. */
  allowance: number;
  requires: SubmissionFields;
  openRegistration: boolean;
  aiStandsIn: boolean;
  /** A `ProjectVisibility` discriminant: public, participants or restricted. */
  visibility: 0 | 1 | 2;
  name: string;
  tagline: string;
  description: string;
  location: string;
  tags: string;
  logo: string;
  banner: string;
  /** When this was last written, so the offer to resume can say how old it is. */
  savedAt: number;
}

/** Unknown or older draft values fail closed rather than opening a gallery. */
function asVisibility(value: number): 0 | 1 | 2 {
  return value === 0 || value === 1 || value === 2 ? value : 2;
}

/** Restores one string field, and only if what was on disk is one. */
function text(value: unknown, set: (next: string) => void) {
  if (typeof value === "string") {
    set(value);
  }
}

/**
 * A prize written in dollars, as an amount of the token it will be paid in.
 *
 * Both sides are held at seven decimal places and the arithmetic is done in
 * integers, so the string this returns fed back through `toSmallestUnit` gives
 * exactly the number of stroops counted here. A float divide would agree to
 * about fifteen digits and disagree on the last one, which is the difference
 * between a vault that is funded and a vault that is one stroop short of the
 * amount the contract insists on.
 *
 * Empty when there is no rate, rather than zero. Zero is a prize somebody
 * deliberately set to nothing; a missing rate is a figure that is not known
 * yet, and the two must not render the same.
 */
function inAsset(dollars: string, price: number | null): string {
  if (price === null || price <= 0) {
    return "";
  }

  const scale = BigInt(10_000_000);
  const perToken = BigInt(Math.round(price * 10_000_000));

  if (perToken === BigInt(0)) {
    return "";
  }

  return unitsToString((toSmallestUnit(dollars) * scale) / perToken);
}

/** Stroops back to the decimal string the rest of this file passes around. */
function unitsToString(units: bigint): string {
  const scale = BigInt(10_000_000);

  return `${units / scale}.${(units % scale).toString().padStart(7, "0")}`;
}

/**
 * A token amount as dollars, for the line under the figure that decides things.
 *
 * A float is right here and wrong two functions up. Nothing is encoded from
 * this: it is a number somebody reads to know roughly what they are committing,
 * and it is rounded to cents on the way out anyway.
 */
function dollarsOf(units: bigint, price: number): string {
  return ((Number(units) / 10_000_000) * price).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
}

/** The descriptions as the digest and the stored row both key them: by symbol. */
function wordsOf(tracks: Track[]): CriterionWords {
  return Object.fromEntries(
    tracks.map((track) => [
      track.id,
      Object.fromEntries(
        track.criteria.map((criterion) => [criterion.id, (criterion.description ?? "").trim()]),
      ),
    ]),
  );
}

function blankTrack(): Track {
  return {
    id: "",
    criteria: [{ id: "", weightBps: 0, description: "" }],
    prizes: [{ rank: 1, amount: "" }],
    noAwardAllowed: false,
  };
}

/** What a track still needs, in the words of its own boxes. */
function missingFrom(track: Track): string[] {
  const weight = track.criteria.reduce((sum, c) => sum + c.weightBps, 0);

  return [
    /* Names measured as the symbols they will become. A track or a criterion
       called "!!" is a phrase with nothing in it once the contract has it. */
    ...(symbolOf(track.id).length === 0 ? ["Track name"] : []),
    ...(track.prizes.some((prize) => toSmallestUnit(prize.amount) <= BigInt(0)) ? ["Prize amount"] : []),
    ...(track.criteria.some((criterion) => symbolOf(criterion.id).length === 0) ? ["Criterion name"] : []),
    /* Every criterion explained. A symbol and a weight are enough to count a
       score and not enough to give one, and the AI review is handed nothing
       else to read. */
    ...(track.criteria.some((criterion) => (criterion.description ?? "").trim().length === 0)
      ? ["What judges look for"]
      : []),
    ...(weight === WEIGHT_TOTAL_BPS ? [] : ["Scoring has to add up to 100%"]),
  ];
}

function ordinal(rank: number): string {
  return ["1st", "2nd", "3rd"][rank - 1] ?? `${rank}th`;
}

/**
 * The prize table as a person reads it, not as the ledger stores it.
 *
 * The fraction is kept when there is one, so a small amount never reads as
 * zero. This is the figure somebody is committing money against.
 */
function format(amount: bigint): string {
  const scale = BigInt(10_000_000);
  const whole = amount / scale;
  const fraction = (amount % scale).toString().padStart(7, "0").replace(/0+$/, "");

  return fraction.length === 0
    ? whole.toLocaleString("en-US")
    : `${whole.toLocaleString("en-US")}.${fraction}`;
}

/**
 * The three answers, in the order they get stricter, each with the colour it
 * takes once it is the one chosen.
 *
 * Colour because the five rows are read as a set: an organizer wants to see at
 * a glance how much they are asking of a team, and five identical black pills
 * make that a reading exercise. Red for a field nobody will see, amber for one
 * that is offered, green for one that is demanded.
 *
 * The middle one says "Optional" because that is the word the submission form
 * puts beside the field. "Offered" was written from the organizer's side and
 * described the same state in a word no team ever reads.
 */
const RULES: { rule: FieldRule; label: string; chosen: string }[] = [
  { rule: "unasked", label: "Not asked", chosen: "bg-broken text-paper" },
  { rule: "optional", label: "Optional", chosen: "bg-signal text-signal-ink" },
  { rule: "required", label: "Required", chosen: "bg-verified text-paper" },
];

const REQUIRED_FIELDS: { field: keyof SubmissionFields; label: string }[] = [
  { field: "repository", label: "Repository" },
  { field: "demoVideo", label: "Demo video" },
  { field: "liveUrl", label: "Live site" },
  { field: "pitchDeck", label: "Pitch deck" },
  { field: "deployedContract", label: "Deployed contract" },
];

/**
 * One question with a few answers, and a sentence about the chosen one only.
 *
 * Every answer used to be a card carrying its own sentence, which made three
 * questions a screen of reading. The names tell most people enough, and picking
 * one is how the rest find out what it means.
 */
function Pick<T extends string | number | boolean>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: { value: T; label: string; detail: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-[1.125rem] font-bold text-ink">{title}</legend>

      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={option.value === value}
            className={`h-10 rounded-full px-4 text-[0.9375rem] transition-colors duration-150 ease-settle ${
              option.value === value
                ? "bg-ink font-semibold text-paper"
                : "text-ink ring-1 ring-inset ring-rule hover:bg-paper-sunk"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <p className="mt-2 text-[0.875rem] text-ink-soft">
        {options.find((option) => option.value === value)?.detail}
      </p>
    </fieldset>
  );
}

/**
 * One field a submission can carry, and what it is worth here.
 *
 * Three buttons rather than a checkbox, because the answer stopped being yes
 * or no. A tick could say a field was compulsory and could not say whether an
 * unticked one was wanted at all.
 */
function Requirement({
  label,
  rule,
  onChange,
}: {
  label: string;
  rule: FieldRule;
  onChange: (next: FieldRule) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <span className="text-[1rem] text-ink">{label}</span>

      <div className="flex gap-0.5 rounded-[0.625rem] bg-paper-sunk p-0.5">
        {RULES.map((choice) => (
          <button
            key={choice.rule}
            type="button"
            onClick={() => onChange(choice.rule)}
            aria-pressed={rule === choice.rule}
            className={`rounded-[0.4375rem] px-3 py-1.5 text-[0.875rem] transition-colors duration-150 ease-settle ${
              rule === choice.rule
                ? `${choice.chosen} shadow-sm`
                : "text-ink-faint hover:text-ink-soft"
            }`}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}
