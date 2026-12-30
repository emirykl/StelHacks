"use client";

import { useState } from "react";

import { Mark, Web } from "../../components/marks";
import { Button } from "../../components/primitives";
import { Failure } from "../../components/toast";
import { aiOrder, bestReviews, outOfHundred, type AiReview } from "../../../lib/ai-review";
import {
  averageOf,
  figure,
  NOTE_LIMIT,
  pointsOf,
  scoreFrom,
  totalOf,
  worthOf,
  type JudgeScore,
  type Scores,
} from "../../../lib/judge-scores";
import type { Card } from "../../../lib/project";
import { ownLink } from "../../../lib/site";
import type { Entry } from "../../../lib/submissions";
import { titleOf } from "../../../lib/words";
import { Report } from "./ai-review";

/**
 * Every project in one track, best first, with everything anybody on the bench
 * thinks of it one press away.
 *
 * The list is long on purpose and short by default: ten rows are something to
 * read, and a hundred are something to search, so a judge opens as much of it
 * as they want.
 */

type Criteria = readonly { id: string; weightBps: number }[];

export interface ProjectsProps {
  entries: Entry[];
  cards: Record<number, Card>;
  criteria: Criteria;
  /** What each criterion means at this event, by criterion symbol. */
  described: Record<string, string>;
  reviews: AiReview[];
  scores: JudgeScore[];
  nameOf: (judge: string) => string;
  /** The seat this account scores from, or null when it holds none here. */
  seat: string | null;
  /** Whether a score can be given right now. */
  open: boolean;
  /** Whether a run can be asked for right now. */
  canRead: boolean;
  onRead: (team: number) => void;
  onSave: (team: number, scores: Scores, note: string) => Promise<string | null>;
}

const STEPS = [10, 100] as const;

/** The projects of one track in the order the list shows them. */
export function listed(entries: readonly Entry[], reviews: readonly AiReview[], scores: readonly JudgeScore[], criteria: Criteria, by: "ai" | "judges"): number[] {
  const order = aiOrder(entries.map((entry) => entry.team), bestReviews(reviews));

  if (by === "ai") {
    return order;
  }

  const average = (team: number) => averageOf(scores.filter((one) => one.team === team), criteria) ?? -1;

  /* A stable sort over the AI's order, so projects no judge has scored keep it. */
  return order.sort((a, b) => average(b) - average(a));
}

export function Projects(props: ProjectsProps) {
  const { entries, cards, criteria, reviews, scores } = props;
  const read = bestReviews(reviews);
  const anyRead = entries.some((entry) => (read.get(entry.team)?.totalScore ?? null) !== null);
  const [by, setBy] = useState<"ai" | "judges">("ai");
  const [limit, setLimit] = useState<number>(STEPS[0]);
  const [opened, setOpened] = useState<number | null>(null);

  const order = listed(entries, reviews, scores, criteria, anyRead ? by : "judges");
  const shown = order.slice(0, limit);

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[1.25rem] font-semibold text-ink">
          Projects <span className="tabular font-normal text-ink-faint">{entries.length}</span>
        </h2>

        <div className="flex flex-wrap gap-2">
          {anyRead && (
            <Choices
              label="Order by"
              value={by}
              options={[
                { value: "ai", text: "AI score" },
                { value: "judges", text: "Judges' score" },
              ]}
              onPick={setBy}
            />
          )}

          {entries.length > STEPS[0] && (
            <Choices
              label="How many to show"
              value={limit}
              options={[
                { value: STEPS[0], text: `Top ${STEPS[0]}` },
                ...(entries.length > STEPS[1] ? [{ value: STEPS[1] as number, text: `Top ${STEPS[1]}` }] : []),
                { value: Infinity, text: "All" },
              ]}
              onPick={setLimit}
            />
          )}
        </div>
      </div>

      <ol className="mt-4 overflow-hidden rounded-[1.25rem] bg-paper ring-1 ring-rule-neutral">
        {shown.map((team, at) => {
          const entry = entries.find((one) => one.team === team)!;
          const given = scores.filter((one) => one.team === team);
          const review = read.get(team);
          const average = averageOf(given, criteria);
          const card = cards[team];
          const isOpen = opened === team;

          return (
            <li key={team} className="border-b border-rule-neutral last:border-b-0">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpened(isOpen ? null : team)}
                className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors duration-150 ease-settle sm:gap-4 sm:px-6 ${
                  isOpen ? "bg-paper-deep" : "hover:bg-paper-deep"
                }`}
              >
                <span className="tabular w-6 shrink-0 text-[0.9375rem] font-semibold text-ink-faint">{at + 1}</span>

                {card?.logoUrl ? (
                  <img src={card.logoUrl} alt="" className="size-9 shrink-0 rounded-[0.5rem] object-cover ring-1 ring-rule" />
                ) : (
                  <span aria-hidden className="hatch size-9 shrink-0 rounded-[0.5rem] ring-1 ring-rule" />
                )}

                <span className="min-w-0 flex-1 truncate text-[1rem] font-semibold text-ink underline decoration-rule-strong underline-offset-4">
                  {card?.title ?? `Team ${team}`}
                </span>

                <Figure
                  label={given.length === 0 ? "Judges" : given.length === 1 ? "1 judge" : `${given.length} judges`}
                  value={average}
                />
                <Figure
                  label="AI"
                  value={review?.totalScore == null ? null : outOfHundred(review.totalScore)}
                />
              </button>

              {isOpen && <Detail {...props} entry={entry} card={card} given={given} review={review} />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Figure({ label, value }: { label: string; value: number | null }) {
  return (
    <span className="w-14 shrink-0 text-right sm:w-20">
      <span className="tabular block text-[1.0625rem] font-semibold leading-tight text-ink">
        {value === null ? "–" : figure(value)}
      </span>
      <span className="block text-[0.75rem] text-ink-soft">{label}</span>
    </span>
  );
}

function Choices<T extends string | number>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T;
  options: { value: T; text: string }[];
  onPick: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-full bg-paper-deep p-1 ring-1 ring-inset ring-rule-neutral">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onPick(option.value)}
          className={`h-8 rounded-full px-3 text-[0.8125rem] font-semibold transition-colors duration-150 ease-settle ${
            option.value === value ? "bg-ink text-signal-bright" : "text-ink-soft hover:text-ink"
          }`}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}

/** One project, opened: where to look at it, what everybody gave it, and why. */
function Detail({
  entry,
  card,
  given,
  review,
  criteria,
  described,
  nameOf,
  seat,
  open,
  canRead,
  onRead,
  onSave,
}: ProjectsProps & {
  entry: Entry;
  card: Card | undefined;
  given: JudgeScore[];
  review: AiReview | undefined;
}) {
  const notes = given.filter((one) => one.note.length > 0);

  return (
    <div className="space-y-7 border-t border-rule-neutral px-4 py-6 sm:px-6">
      <div>
        {card?.summary != null && (
          <p className="max-w-[46rem] text-[0.9375rem] leading-relaxed text-ink-soft">{card.summary}</p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <Visit href={ownLink(entry.uri)}>Project page</Visit>
          {card?.repositoryUrl != null && (
            <Visit href={card.repositoryUrl} icon={<Mark where="github" />}>
              GitHub
            </Visit>
          )}
          {card?.liveUrl != null && (
            <Visit href={card.liveUrl} icon={<Web />}>
              Live
            </Visit>
          )}
          {card?.demoVideoUrl != null && (
            <Visit href={card.demoVideoUrl} icon={<Mark where="youtube" />}>
              Demo
            </Visit>
          )}
        </div>
      </div>

      {(given.length > 0 || review?.totalScore != null) && (
        <div>
          <h3 className="text-[1rem] font-semibold text-ink">Scores</h3>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[26rem] text-left text-[0.9375rem]">
              <thead>
                <tr className="border-b border-rule-strong text-[0.8125rem] text-ink-soft">
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Given by
                  </th>
                  {criteria.map((criterion) => (
                    <th key={criterion.id} scope="col" className="px-3 py-2 text-right font-medium">
                      {titleOf(criterion.id)} / {figure(worthOf(criterion))}
                    </th>
                  ))}
                  <th scope="col" className="py-2 pl-3 text-right font-medium">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {given.map((one) => (
                  <Given
                    key={one.judge}
                    who={one.judge === seat ? `${nameOf(one.judge)} (you)` : nameOf(one.judge)}
                    points={criteria.map((criterion) => pointsOf(one.scores[criterion.id] ?? 0, criterion))}
                    total={totalOf(one.scores, criteria)}
                  />
                ))}
                {review?.totalScore != null && (
                  <Given
                    who="AI review"
                    points={criteria.map((criterion) =>
                      pointsOf(review.criteria.find((one) => one.criterion === criterion.id)?.score ?? 0, criterion),
                    )}
                    total={outOfHundred(review.totalScore)}
                  />
                )}
              </tbody>
            </table>
          </div>

          {notes.map((one) => (
            <p key={one.judge} className="mt-3 max-w-[46rem] text-[0.9375rem] leading-relaxed text-ink-soft">
              <span className="font-semibold text-ink">{nameOf(one.judge)}:</span>{" "}
              <span className="whitespace-pre-line">{one.note}</span>
            </p>
          ))}
        </div>
      )}

      {seat !== null && open && (
        <Sheet
          key={given.find((one) => one.judge === seat)?.at ?? "new"}
          criteria={criteria}
          described={described}
          held={given.find((one) => one.judge === seat)}
          onSave={(scores, note) => onSave(entry.team, scores, note)}
        />
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[1rem] font-semibold text-ink">AI review</h3>
          {canRead && (
            <Button size="sm" intent="quiet" onClick={() => onRead(entry.team)}>
              {review?.stage === "deep" ? "Read the code again" : "Read the code with AI"}
            </Button>
          )}
        </div>

        <div className="mt-3">
          {review === undefined ? (
            <p className="text-[0.9375rem] text-ink-soft">The AI has not read this project yet.</p>
          ) : (
            <Report review={review} criteria={[...criteria]} />
          )}
        </div>
      </div>
    </div>
  );
}

function Given({ who, points, total }: { who: string; points: number[]; total: number }) {
  return (
    <tr className="border-b border-rule-neutral">
      <th scope="row" className="py-2.5 pr-4 font-semibold text-ink">
        {who}
      </th>
      {points.map((value, at) => (
        <td key={at} className="tabular px-3 py-2.5 text-right text-ink">
          {figure(value)}
        </td>
      ))}
      <td className="tabular py-2.5 pl-3 text-right font-bold text-ink">{figure(total)}</td>
    </tr>
  );
}

/** One judge's own card. Typed in points out of the weight, which is how a rubric is read. */
function Sheet({
  criteria,
  described,
  held,
  onSave,
}: {
  criteria: Criteria;
  described: Record<string, string>;
  held: JudgeScore | undefined;
  onSave: (scores: Scores, note: string) => Promise<string | null>;
}) {
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    held === undefined
      ? {}
      : Object.fromEntries(
          criteria.map((criterion) => [criterion.id, figure(pointsOf(held.scores[criterion.id] ?? 0, criterion))]),
        ),
  );
  const [note, setNote] = useState(held?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  const filled = criteria.length > 0 && criteria.every((criterion) => (typed[criterion.id] ?? "").length > 0);
  const total = criteria.reduce((sum, criterion) => sum + (Number(typed[criterion.id]) || 0), 0);

  async function save() {
    setBusy(true);
    setRefused(
      await onSave(
        Object.fromEntries(criteria.map((criterion) => [criterion.id, scoreFrom(Number(typed[criterion.id]) || 0, criterion)])),
        note.trim(),
      ),
    );
    setBusy(false);
  }

  return (
    <div className="rounded-[1rem] bg-paper-deep p-5 ring-1 ring-inset ring-rule-neutral">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-[1rem] font-semibold text-ink">Your score</h3>
        <p className="tabular text-[1rem] font-bold text-ink">
          {figure(total)} <span className="text-[0.875rem] font-normal text-ink-soft">/ 100</span>
        </p>
      </div>

      <div className="mt-4 grid gap-x-10 gap-y-4 sm:grid-cols-2">
        {criteria.map((criterion) => {
          const worth = worthOf(criterion);

          return (
            <label key={criterion.id} className="flex items-start justify-between gap-4">
              <span className="min-w-0">
                <span className="block text-[0.9375rem] font-semibold text-ink">{titleOf(criterion.id)}</span>
                {described[criterion.id] && (
                  <span className="mt-0.5 block text-[0.8125rem] leading-relaxed text-ink-soft">
                    {described[criterion.id]}
                  </span>
                )}
              </span>

              <span className="flex shrink-0 items-center gap-2">
                <input
                  value={typed[criterion.id] ?? ""}
                  onChange={(event) => setTyped({ ...typed, [criterion.id]: within(event.target.value, worth) })}
                  inputMode="decimal"
                  placeholder="0"
                  aria-label={`${titleOf(criterion.id)}, out of ${figure(worth)}`}
                  className="tabular h-10 w-16 rounded-[0.5rem] bg-paper px-2.5 text-right text-[1rem] text-ink ring-1 ring-inset ring-rule-strong outline-none focus:ring-2 focus:ring-ink"
                />
                <span className="tabular w-8 text-[0.8125rem] text-ink-soft">/ {figure(worth)}</span>
              </span>
            </label>
          );
        })}
      </div>

      <textarea
        value={note}
        onChange={(event) => setNote(event.target.value.slice(0, NOTE_LIMIT))}
        rows={2}
        aria-label="Note for the other judges"
        placeholder="Note for the other judges (optional)"
        className="mt-4 w-full resize-y rounded-[0.625rem] bg-paper px-3 py-2.5 text-[0.9375rem] text-ink ring-1 ring-inset ring-rule-strong outline-none placeholder:text-ink-faint focus:ring-2 focus:ring-ink"
      />

      <div className="mt-3 flex flex-wrap items-center gap-4">
        <Button disabled={busy || !filled} onClick={() => void save()}>
          {busy ? "Saving" : held === undefined ? "Save score" : "Update score"}
        </Button>
        <span className="text-[0.8125rem] text-ink-soft">Only the judges and the organizer can see scores.</span>
      </div>

      <Failure why={refused} />
    </div>
  );
}

function Visit({ href, icon, children }: { href: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-9 items-center gap-2 rounded-full bg-paper px-3.5 text-[0.875rem] font-semibold text-ink ring-1 ring-inset ring-rule-strong transition-colors duration-150 ease-settle hover:bg-paper-deep"
    >
      {icon}
      {children}
    </a>
  );
}

/** What was typed, kept inside the criterion: a mark above the weight does not exist. */
function within(typed: string, worth: number): string {
  const kept = typed
    .replace(",", ".")
    .replace(/[^0-9.]/g, "")
    .replace(/^(\d*\.\d).*$/, "$1");

  return Number(kept) > worth ? figure(worth) : kept;
}
