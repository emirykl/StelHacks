"use client";

import { useState } from "react";

import { CommitButton } from "../../components/commit-button";
import { Button } from "../../components/primitives";
import { isDecided, type Pick } from "../../../lib/picks";

/**
 * Who is rewarded in one track, and what the judges still have to do about it.
 *
 * One box with one job at a time: choose, answer, wait, or read the outcome.
 * The order is the judges' to make. Neither their scores nor the AI's bind it,
 * and nobody outside this page is shown either.
 */
export interface WinnersProps {
  /** The projects still standing in the track, in the order they are listed. */
  teams: number[];
  /** How many of them are rewarded. */
  places: number;
  pick: Pick | undefined;
  /** The judges of this track. */
  bench: string[];
  /** The connected wallet. */
  wallet: string | null;
  /** Unix seconds. */
  closes: number;
  aiStandsIn: boolean;
  titleOf: (team: number) => string;
  nameOf: (judge: string) => string;
  /** What is being signed right now, if anything is. */
  busy: boolean;
  onPropose: (teams: number[]) => void;
  onAnswer: (round: number, agrees: boolean) => void;
}

export function Winners(props: WinnersProps) {
  const { teams, places, pick, bench, wallet, closes, aiStandsIn, titleOf, nameOf, busy, onPropose, onAnswer } = props;
  const [choosing, setChoosing] = useState(false);

  const seated = wallet !== null && bench.includes(wallet);
  const needed = Math.floor(bench.length / 2) + 1;
  const alone = bench.length === 1;
  const mine = pick !== undefined && pick.proposedBy === wallet;
  const answered = wallet !== null && pick !== undefined && pick.answered.includes(wallet);

  const chooser = choosing && seated && !isDecided(pick) && (
    <Chooser
      key={pick?.round ?? 0}
      teams={teams}
      places={places}
      start={pick?.teams ?? []}
      alone={alone}
      titleOf={titleOf}
      busy={busy}
      onCancel={() => setChoosing(false)}
      onPropose={(chosen) => {
        setChoosing(false);
        onPropose(chosen);
      }}
    />
  );

  const otherwise = aiStandsIn && !isDecided(pick) && (
    <p className="mt-4 text-[0.875rem] leading-relaxed text-ink-soft">
      If no winners are chosen by <When at={closes} />, the results given by the AI review apply.
    </p>
  );

  if (teams.length === 0) {
    return <Box title="No projects in this track" />;
  }

  if (isDecided(pick)) {
    return (
      <Box
        title="Winners decided"
        tone="done"
        note={pick!.status === "ai" ? "Chosen by the AI review, because the judges did not decide in time." : undefined}
      >
        <Places teams={pick!.teams} titleOf={titleOf} />
        <p className="mt-4 text-[0.875rem] text-ink-soft">
          The hackathon ends on <When at={closes} />. The winners are announced and the prizes are sent on that date.
        </p>
      </Box>
    );
  }

  if (pick?.status === "open") {
    return (
      <Box title={mine ? "You selected these winners" : `${nameOf(pick.proposedBy ?? "")} selected these winners`} tone="waiting">
        {chooser || (
          <>
            <Places teams={pick.teams} titleOf={titleOf} />

            <p className="mt-4 text-[0.875rem] text-ink-soft">
              {pick.agreed} of the {needed} judges needed agree
              {pick.refused > 0 && `, ${pick.refused} ${pick.refused === 1 ? "does" : "do"} not`}.
            </p>

            {seated && !answered && (
              <div className="mt-5 flex flex-wrap gap-3">
                <Reply tone="agree" disabled={busy} onClick={() => onAnswer(pick.round, true)}>
                  I agree
                </Reply>
                <Reply tone="refuse" disabled={busy} onClick={() => onAnswer(pick.round, false)}>
                  I do not agree
                </Reply>
              </div>
            )}

            {seated && answered && !mine && <Quiet>You have answered. The other judges have been asked.</Quiet>}

            {mine && (
              <div className="mt-5">
                <Button intent="quiet" disabled={busy} onClick={() => setChoosing(true)}>
                  Change the list
                </Button>
              </div>
            )}

            {!seated && <Outside wallet={wallet} />}
          </>
        )}
        {otherwise}
      </Box>
    );
  }

  return (
    <Box
      title={pick?.status === "refused" ? "The last list was not accepted" : "No winners selected yet"}
      note={pick?.status === "refused" ? "Talk it over and select the winners again." : undefined}
      tone={pick?.status === "refused" ? "refused" : undefined}
    >
      {chooser ||
        (seated ? (
          <div className="mt-5">
            <CommitButton size="sm" disabled={busy} onClick={() => setChoosing(true)}>
              Select winners
            </CommitButton>
          </div>
        ) : (
          <Outside wallet={wallet} />
        ))}
      {otherwise}
    </Box>
  );
}

/** One select per place. A project already chosen higher up is not offered twice. */
function Chooser({
  teams,
  places,
  start,
  alone,
  titleOf,
  busy,
  onCancel,
  onPropose,
}: {
  teams: number[];
  places: number;
  /** The last list, when there was one: a second round is usually one change away from it. */
  start: number[];
  alone: boolean;
  titleOf: (team: number) => string;
  busy: boolean;
  onCancel: () => void;
  onPropose: (teams: number[]) => void;
}) {
  const from = start.filter((team) => teams.includes(team));
  const [chosen, setChosen] = useState<number[]>(() =>
    [...from, ...teams.filter((team) => !from.includes(team))].slice(0, places),
  );

  function put(at: number, team: number) {
    /* Choosing a project that already has a place swaps the two, so the list is
       always complete and never names one project twice. */
    const held = chosen.indexOf(team);
    const next = [...chosen];

    if (held >= 0) {
      next[held] = chosen[at]!;
    }

    next[at] = team;
    setChosen(next);
  }

  return (
    <div className="mt-4">
      <div className="grid gap-3">
        {chosen.map((team, at) => (
          <label key={at} className="flex items-center gap-3">
            <Place at={at} />
            <select
              value={team}
              onChange={(event) => put(at, Number(event.target.value))}
              className="h-11 min-w-0 flex-1 rounded-[0.625rem] bg-paper px-3 text-[1rem] text-ink ring-1 ring-inset ring-rule-strong outline-none focus:ring-2 focus:ring-ink"
            >
              {teams.map((one) => (
                <option key={one} value={one}>
                  {titleOf(one)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <CommitButton size="sm" disabled={busy} onClick={() => onPropose(chosen)}>
          {alone ? "Confirm winners" : "Send to the other judges"}
        </CommitButton>
        <Button intent="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>

      <Quiet>
        {alone
          ? "You sign this with your wallet. It cannot be changed afterwards."
          : "You sign this with your wallet. The other judges are asked to agree."}
      </Quiet>
    </div>
  );
}

function Places({ teams, titleOf }: { teams: number[]; titleOf: (team: number) => string }) {
  return (
    <ol className="mt-4 grid gap-2">
      {teams.map((team, at) => (
        <li key={team} className="flex items-center gap-3">
          <Place at={at} />
          <span className="min-w-0 truncate text-[1.0625rem] font-semibold text-ink">{titleOf(team)}</span>
        </li>
      ))}
    </ol>
  );
}

function Place({ at }: { at: number }) {
  return (
    <span
      className={`tabular grid size-8 shrink-0 place-items-center rounded-full text-[0.9375rem] font-bold ${
        at === 0 ? "bg-signal-bright text-ink" : "bg-ink text-signal-bright"
      }`}
    >
      {at + 1}
    </span>
  );
}

function Reply({
  tone,
  disabled,
  onClick,
  children,
}: {
  tone: "agree" | "refuse";
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`h-12 min-w-[9rem] flex-1 rounded-full px-6 text-[1rem] font-semibold text-white transition-[filter,transform] duration-150 ease-settle hover:brightness-95 active:translate-y-px disabled:pointer-events-none disabled:opacity-40 sm:flex-none ${
        tone === "agree" ? "bg-[oklch(50%_0.13_155)]" : "bg-[oklch(53%_0.21_27)]"
      }`}
    >
      {children}
    </button>
  );
}

function Outside({ wallet }: { wallet: string | null }) {
  return (
    <Quiet>
      {wallet === null
        ? "Connect your judge wallet to take part."
        : "The connected wallet is not a judge of this track, so you can only follow along."}
    </Quiet>
  );
}

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 text-[0.875rem] leading-relaxed text-ink-soft">{children}</p>;
}

function Box({
  title,
  note,
  tone,
  children,
}: {
  title: string;
  note?: string;
  tone?: "done" | "waiting" | "refused";
  children?: React.ReactNode;
}) {
  const dot =
    tone === "done" ? "bg-verified" : tone === "waiting" ? "bg-signal-bright" : tone === "refused" ? "bg-danger" : "bg-rule-strong";

  return (
    <section className="rounded-[1.25rem] bg-paper-deep p-6 ring-1 ring-rule-neutral">
      <h2 className="flex items-center gap-2.5 text-[1.125rem] font-semibold text-ink">
        <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${dot}`} />
        {title}
      </h2>
      {note !== undefined && <p className="mt-2 text-[0.9375rem] text-ink-soft">{note}</p>}
      {children}
    </section>
  );
}

/** A moment in the reader's own clock, which is the one a deadline is read in. */
export function When({ at }: { at: number }) {
  return (
    <span suppressHydrationWarning className="font-semibold text-ink">
      {new Date(at * 1000).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}
