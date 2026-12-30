"use client";

import { useCallback, useEffect, useState } from "react";

import type { AiPanel, AiReview, AiRun, Stage } from "../../../lib/ai-review";
import { figure, pointsOf, worthOf } from "../../../lib/judge-scores";
import type { Rules } from "../../../lib/rules";
import { titleOf } from "../../../lib/words";
import { SprintOsShortlist } from "./sprintos-shortlist";

/**
 * The AI review's half of the judges' panel.
 *
 * It reads every project and gives the judges an order with a reason behind
 * every number. The judges choose the winners; its order is only used where
 * they choose nobody, and the panel says so wherever that can happen.
 */

export type GrantedAi = Extract<AiPanel, { access: "granted" }>;

/** The runs and readings of one hackathon, kept fresh while one is going. */
export function useAiReview(contractId: string) {
  const [panel, setPanel] = useState<AiPanel | null>(null);
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  const load = useCallback(async () => {
    const answer = await fetch(`/api/ai-review?contract=${contractId}`, { cache: "no-store" })
      .then((response) => response.json() as Promise<AiPanel>)
      .catch(() => null);

    if (answer !== null) {
      setPanel(answer);
    }
  }, [contractId]);

  useEffect(() => {
    void load();
  }, [load]);

  const inFlight =
    panel?.access === "granted" &&
    panel.runs.some((run) => run.status === "queued" || run.status === "running");

  /* Only while a run is going, and only while somebody is looking. A quick run
     moves in minutes and a deep one in hours, so a minute is enough to see it
     move. A run queued while the reviewer is not running stays queued, and a
     tab left open on it used to ask four times a minute until somebody closed
     it; a hidden tab now waits and catches up when it is shown again. */
  useEffect(() => {
    if (!inFlight) {
      return;
    }

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void load();
      }
    }, 60_000);

    const shown = () => {
      if (document.visibilityState === "visible") {
        void load();
      }
    };

    document.addEventListener("visibilitychange", shown);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", shown);
    };
  }, [inFlight, load]);

  /** Whether the run was actually queued, so a chained flow stops rather than waits for a run nobody started. */
  const start = async (stage: Stage, teams: number[] | null): Promise<boolean> => {
    setAsking(true);
    setRefused(null);

    const answer = await fetch("/api/ai-review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contract: contractId,
        action: "start",
        stage,
        ...(teams === null ? {} : { teams }),
      }),
    }).catch(() => null);

    const queued = answer !== null && answer.ok;

    if (!queued) {
      const said = (await answer?.json().catch(() => null)) as { error?: string } | null;

      setRefused(said?.error ?? "The review could not be started.");
    }

    setAsking(false);
    await load();

    return queued;
  };

  const keepShortlist = async (size: number | null) => {
    setRefused(null);

    const answer = await fetch("/api/ai-review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contract: contractId, action: "shortlist", size }),
    }).catch(() => null);

    if (answer === null || !answer.ok) {
      const said = (await answer?.json().catch(() => null)) as { error?: string } | null;

      setRefused(said?.error ?? "The shortlist could not be saved.");
    }

    await load();
  };

  return { panel, busy: asking || inFlight, refused, load, start, keepShortlist };
}

/** One button that has every project read, and what that reading is doing. */
export function AiRuns({
  contractId,
  open,
  count,
  panel,
  busy,
  trackOf,
  onStart,
  onShortlist,
  reload,
}: {
  contractId: string;
  open: boolean;
  count: number;
  panel: GrantedAi;
  busy: boolean;
  trackOf: (team: number) => string;
  onStart: (stage: Stage, teams: number[] | null) => Promise<boolean>;
  onShortlist: (size: number | null) => Promise<void>;
  reload: () => Promise<void>;
}) {
  /* While the chained flow is walking it shows the run's progress itself, and
     two displays for one run would be two answers to the same question. */
  const [chained, setChained] = useState(false);
  const latest = panel.runs[0] ?? null;

  return (
    <div className="space-y-4">
      <SprintOsShortlist
        contractId={contractId}
        open={open}
        count={count}
        shortlistSize={panel.shortlistSize}
        runs={panel.runs}
        reviews={panel.reviews}
        busy={busy}
        trackOf={trackOf}
        onStart={onStart}
        onShortlist={onShortlist}
        reload={reload}
        onActive={setChained}
      />

      {!chained && latest !== null && (latest.status === "queued" || latest.status === "running") && (
        <Progress run={latest} />
      )}

      {latest?.status === "failed" && (
        <p className="max-w-[46rem] text-[0.9375rem] leading-relaxed text-broken">
          The last AI review stopped before it finished
          {latest.error === null ? "." : `: ${latest.error}`} Projects it already read are kept. Starting it
          again reads the rest.
        </p>
      )}
    </div>
  );
}

function Progress({ run }: { run: AiRun }) {
  const share = run.total === 0 ? 0 : run.done / run.total;

  return (
    <div className="rounded-[1.25rem] bg-paper p-6 ring-1 ring-rule sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="text-[1.125rem] font-semibold text-ink">
          {run.stage === "quick" ? "Quick review" : "Deep review"}{" "}
          {run.status === "queued" ? "is about to start" : "in progress"}
        </p>

        {run.status === "running" && run.total > 0 && (
          <p className="tabular label text-ink-faint">
            {run.done} of {run.total} read
          </p>
        )}
      </div>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-paper-sunk">
        <div
          className="h-full rounded-full bg-ink transition-[width] duration-700 ease-settle"
          style={{ width: `${Math.max(share * 100, run.status === "running" ? 2 : 0)}%` }}
        />
      </div>

      <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-soft">
        {run.stage === "deep"
          ? "Reading source code takes time, possibly hours. The list fills in as projects finish; you can leave and come back."
          : "Usually a few minutes. The list fills in as projects finish."}
      </p>
    </div>
  );
}

/**
 * What the machine wrote about one project, criterion by criterion.
 *
 * Always labelled AI, so its number is never read as a colleague's.
 */
export function Report({ review, criteria }: { review: AiReview; criteria: Rules["tracks"][number]["criteria"] }) {
  if (review.status !== "reviewed") {
    return (
      <p className="max-w-[46rem] text-[0.9375rem] leading-relaxed text-ink-soft">
        {review.status === "declined"
          ? "The AI declined to review this project."
          : "The AI could not produce a review of this project."}{" "}
        {review.error ?? ""} It is in the list so that it is read by hand rather
        than forgotten.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {review.report !== null && (
        <p className="max-w-[46rem] text-[1rem] leading-relaxed text-ink">{review.report}</p>
      )}

      <div className="border-t border-rule">
        {review.criteria.map((criterion) => {
          const rule = criteria.find((one) => one.id === criterion.criterion) ?? { weightBps: 0 };

          return (
            <div key={criterion.criterion} className="border-b border-rule py-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-[1rem] text-ink">{titleOf(criterion.criterion)}</span>

                {/* On the judge's own scale, points out of the criterion's
                    weight, so the two can be compared without arithmetic. */}
                <span className="tabular shrink-0 text-[0.9375rem] text-ink">
                  <span className="label mr-1.5 text-ink-faint">AI</span>
                  {figure(pointsOf(criterion.score, rule))}
                  <span className="label ml-2 text-ink-faint">of {figure(worthOf(rule))}</span>
                </span>
              </div>

              <p className="mt-2 max-w-[44rem] text-[0.9375rem] leading-relaxed text-ink-soft">
                {criterion.reason}
              </p>

              {criterion.evidence.length > 0 && (
                <List title="Evidence" items={criterion.evidence} quoted />
              )}

              {criterion.concerns.length > 0 && <List title="Concerns" items={criterion.concerns} />}
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <List title="Strengths" items={review.strengths} />
        <List title="Weaknesses" items={review.weaknesses} />
        <List title="Missing information" items={review.missingInformation} />
      </div>

      {review.unread.length > 0 && (
        <details className="text-[0.875rem] text-ink-soft">
          <summary className="cursor-pointer text-ink-faint">
            {review.unread.length} files were too many to read and were not seen by the AI
          </summary>
          <p className="mt-2 break-all font-mono text-[0.8125rem] leading-relaxed">
            {review.unread.join(", ")}
          </p>
        </details>
      )}

      <p className="label text-ink-faint">
        {review.stage === "quick" ? "Quick review" : "Deep review"} by {review.model},{" "}
        <span suppressHydrationWarning>
          {new Date(review.reviewedAt).toLocaleString(undefined, {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
        {review.commitSha !== null && <> · commit {review.commitSha.slice(0, 7)}</>}
      </p>
    </div>
  );
}

function List({ title, items, quoted }: { title: string; items: string[]; quoted?: boolean }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="mt-3">
      <p className="label text-ink-faint">{title}</p>

      <ul className="mt-1.5 space-y-1.5">
        {items.map((item, at) => (
          <li
            key={at}
            className={`text-[0.9375rem] leading-relaxed ${
              quoted ? "border-l-2 border-rule pl-3 text-ink-soft" : "text-ink-soft"
            }`}
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
