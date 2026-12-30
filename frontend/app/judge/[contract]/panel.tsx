"use client";

import { useState } from "react";

import type { Stage } from "../../../lib/ai-review";
import type { CriterionWords } from "../../../lib/criteria";
import type { JudgeRoom, Scores } from "../../../lib/judge-scores";
import { isDecided, type Pick } from "../../../lib/picks";
import type { Card } from "../../../lib/project";
import type { Rules } from "../../../lib/rules";
import type { Entry } from "../../../lib/submissions";
import { titleOf } from "../../../lib/words";
import { AiRuns, type GrantedAi } from "./ai-review";
import { listed, Projects } from "./projects";
import { When, Winners } from "./winners";

/**
 * The room the judges share.
 *
 * Every judge sees the same thing: what the AI thinks, what each colleague
 * gave, and where the winners stand. One track at a time, because each track
 * has its own projects, its own judges and its own winners.
 *
 * Drawn from what it is handed and nothing else, so everything that talks to
 * the chain or to us stays in `console.tsx`.
 */
export interface PanelProps {
  contractId: string;
  phase: number;
  rules: Rules;
  entries: Entry[];
  cards: Record<number, Card>;
  words: CriterionWords;
  /** Null on a contract from before judges chose the winners. */
  picks: Record<string, Pick> | null;
  room: Extract<JudgeRoom, { access: "granted" }>;
  ai: GrantedAi;
  aiBusy: boolean;
  wallet: string | null;
  busy: boolean;
  onStart: (stage: Stage, teams: number[] | null) => Promise<boolean>;
  onShortlist: (size: number | null) => Promise<void>;
  reloadAi: () => Promise<void>;
  onSave: (track: string, team: number, scores: Scores, note: string) => Promise<string | null>;
  onPropose: (track: string, teams: number[]) => void;
  onAnswer: (track: string, round: number, agrees: boolean) => void;
}

const JUDGING = 4;

export function Panel(props: PanelProps) {
  const { contractId, phase, rules, entries, cards, words, picks, room, ai, aiBusy, wallet, busy } = props;
  const standing = entries.filter((entry) => !entry.invalid);
  const tracks = rules.tracks;

  /* The judge's own track first, since that is where their work is. */
  const [track, setTrack] = useState(
    () => tracks.find((one) => rules.bench.some((seat) => room.mine.includes(seat.judge) && seat.tracks.includes(one.id)))?.id ?? tracks[0]?.id ?? "",
  );

  const criteria = tracks.find((one) => one.id === track)?.criteria ?? [];
  const here = standing.filter((entry) => entry.track === track);
  const bench = rules.bench.filter((one) => one.tracks.includes(track)).map((one) => one.judge);
  const names = new Map(room.judges.map((judge) => [judge.address, judge.name]));
  const nameOf = (judge: string) => names.get(judge) ?? (judge === "" ? "A judge" : `Judge ${judge.slice(0, 4)}…${judge.slice(-4)}`);
  const trackOf = (team: number) => entries.find((entry) => entry.team === team)?.track ?? "";
  const order = listed(here, ai.reviews, room.scores, criteria, "ai");
  const places = Math.min(rules.tiers.filter((tier) => tier.track === track).length, here.length);

  return (
    <div className="space-y-8">
      {phase < JUDGING && (
        <p className="rounded-[1rem] bg-paper-deep px-5 py-4 text-[0.9375rem] text-ink-soft ring-1 ring-inset ring-rule-neutral">
          Scoring opens once the projects are final. The AI review can already read them.
        </p>
      )}

      {phase === JUDGING && !tracks.every((one) => isDecided(picks?.[one.id])) && (
        <p className="text-[0.9375rem] text-ink-soft">
          Judging closes <When at={rules.schedule.judgingCloses} />.
        </p>
      )}

      {tracks.length > 1 && (
        <div role="tablist" aria-label="Tracks" className="flex flex-wrap gap-2">
          {tracks.map((one) => (
            <button
              key={one.id}
              type="button"
              role="tab"
              aria-selected={one.id === track}
              onClick={() => setTrack(one.id)}
              className={`h-10 rounded-full px-4 text-[0.9375rem] font-semibold transition-colors duration-150 ease-settle ${
                one.id === track
                  ? "bg-ink text-signal-bright"
                  : "bg-paper-deep text-ink ring-1 ring-inset ring-rule-neutral hover:bg-rule-neutral"
              }`}
            >
              {titleOf(one.id)}
              {isDecided(picks?.[one.id]) && " ✓"}
            </button>
          ))}
        </div>
      )}

      {phase >= JUDGING &&
        (picks === null ? (
          <p className="rounded-[1rem] bg-paper-deep px-5 py-4 text-[0.9375rem] text-ink-soft ring-1 ring-inset ring-rule-neutral">
            This hackathon was created before judges could choose the winners, so they cannot be selected here.
          </p>
        ) : (
          (phase === JUDGING || picks[track] !== undefined) && (
            <Winners
              key={track}
              teams={order}
              places={places}
              pick={picks[track]}
              bench={bench}
              wallet={wallet}
              closes={rules.schedule.judgingCloses}
              aiStandsIn={rules.aiStandsIn}
              titleOf={(team) => cards[team]?.title ?? `Team ${team}`}
              nameOf={nameOf}
              busy={busy}
              onPropose={(teams) => props.onPropose(track, teams)}
              onAnswer={(round, agrees) => props.onAnswer(track, round, agrees)}
            />
          )
        ))}

      {phase <= JUDGING && standing.length > 0 && (
        <AiRuns
          contractId={contractId}
          open
          count={standing.length}
          panel={ai}
          busy={aiBusy}
          trackOf={trackOf}
          onStart={props.onStart}
          onShortlist={props.onShortlist}
          reload={props.reloadAi}
        />
      )}

      {here.length > 0 && (
        <Projects
          key={`projects-${track}`}
          entries={here}
          cards={cards}
          criteria={criteria}
          described={words[track] ?? {}}
          reviews={ai.reviews}
          scores={room.scores}
          nameOf={nameOf}
          seat={bench.find((judge) => room.mine.includes(judge)) ?? null}
          open={phase === JUDGING}
          canRead={phase <= JUDGING && !aiBusy}
          onRead={(team) => void props.onStart("deep", [team])}
          onSave={(team, scores, note) => props.onSave(track, team, scores, note)}
        />
      )}
    </div>
  );
}
