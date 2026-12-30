"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  outOfHundred,
  shortlistOf,
  startedRun,
  type AiReview,
  type AiRun,
  type Stage,
} from "../../../lib/ai-review";
import { SprintOsFox } from "../../components/sprintos-fox";
import styles from "./sprintos-shortlist.module.css";

/**
 * One button that walks the whole first pass, and shows it walking.
 *
 * The two reviews a judge would otherwise start by hand, in the order they are
 * almost always wanted: read every submission against the frozen rubric, rank
 * what comes back, then spend the expensive deep read only on the projects
 * that earned one. Nothing new happens on the server — this presses the same
 * two buttons `Start` and `DeepConfirm` already press, in sequence, and every
 * step it takes is one a judge can also take alone if they would rather.
 *
 * It is called a shortlist and not a result, and that is not timidity. The
 * scores that decide this hackathon are the ones judges sign; SprintOS cannot
 * remove a project, cannot rank one out, and cannot move a prize. What it can
 * do is tell three judges facing three hundred entries where to start.
 *
 * ## Why the progress is spelled out rather than spun
 *
 * A spinner says "wait" and nothing else, and this wait is long: minutes for
 * the quick pass, possibly hours for a deep one. A judge watching a bar that
 * does not move cannot tell a slow run from a stuck one. So every stage names
 * itself, carries its own count, and the projects appear as they are read —
 * which also means the panel is honest about the one stretch where genuinely
 * nothing is happening yet: the minute or less before the review service picks
 * the run off its queue.
 */

/** Used only when the organizer has not set one; they can change it afterwards. */
const DEFAULT_SHORTLIST = 10;

/** While a stage is live. The panel is a progress display; a minute is useless to it. */
const LIVE_POLL_MS = 3_000;

interface Intent {
  stage: Stage;
  /** Run ids that existed when this stage was asked for, so the new one is identifiable. */
  seen: string[];
  /** Once the deep read is going, the quick run that fed it, so its count can still be shown. */
  quickRun?: string;
}

function storageKey(contractId: string): string {
  return `sprintos-shortlist:${contractId}`;
}

/**
 * Survives a reload, because the run does.
 *
 * A judge who refreshes the page mid-pass should find the panel still walking,
 * not a button offering to start the run that is already going. It is per
 * browser rather than per hackathon on purpose: it holds no decision, only
 * whether this tab is the one driving, and a second judge opening the page
 * sees the ordinary progress panel and the manual controls.
 */
function readIntent(contractId: string): Intent | null {
  try {
    const held = window.localStorage.getItem(storageKey(contractId));
    if (held === null) return null;

    const parsed = JSON.parse(held) as Intent;
    return parsed.stage === "quick" || parsed.stage === "deep" ? parsed : null;
  } catch {
    return null;
  }
}

function writeIntent(contractId: string, intent: Intent | null): void {
  try {
    if (intent === null) window.localStorage.removeItem(storageKey(contractId));
    else window.localStorage.setItem(storageKey(contractId), JSON.stringify(intent));
  } catch {
    /* A browser refusing storage costs the resume, not the run. */
  }
}

export interface SprintOsShortlistProps {
  contractId: string;
  /** Whether the hackathon is in a phase that may be reviewed at all. */
  open: boolean;
  /** Submissions still standing after screening. */
  count: number;
  shortlistSize: number | null;
  runs: AiRun[];
  reviews: AiReview[];
  /** Another control is mid-request, or a run this flow did not start is going. */
  busy: boolean;
  trackOf: (team: number) => string;
  criteriaOf: (team: number) => readonly { id: string; weightBps: number }[];
  onStart: (stage: Stage, teams: number[] | null) => Promise<boolean>;
  onShortlist: (size: number | null) => Promise<void>;
  reload: () => Promise<void>;
  /** Lets the panel above hide its own progress box while this one owns the run. */
  onActive: (active: boolean) => void;
}

export function SprintOsShortlist(props: SprintOsShortlistProps) {
  const {
    contractId,
    open,
    count,
    shortlistSize,
    runs,
    reviews,
    busy,
    trackOf,
    criteriaOf,
    onStart,
    onShortlist,
    reload,
    onActive,
  } = props;

  const [intent, setIntent] = useState<Intent | null>(null);
  const [starting, setStarting] = useState(false);
  const [ranking, setRanking] = useState(false);
  const advancing = useRef(false);

  const size = shortlistSize ?? DEFAULT_SHORTLIST;

  /* Storage is read in an effect rather than during render: the server has no
     localStorage, and a value read during render is a hydration mismatch. */
  useEffect(() => {
    setIntent(readIntent(contractId));
  }, [contractId]);

  const keep = useCallback(
    (next: Intent | null) => {
      writeIntent(contractId, next);
      setIntent(next);
    },
    [contractId],
  );

  const active = intent !== null || starting;

  useEffect(() => {
    onActive(active);
  }, [active, onActive]);

  /* The panel's own poll runs at a minute, which is right for a tab somebody
     left open and useless for a display somebody is watching. */
  useEffect(() => {
    if (!active) return;

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, LIVE_POLL_MS);

    return () => clearInterval(timer);
  }, [active, reload]);

  const run = intent === null ? null : startedRun(runs, intent.stage, intent.seen);

  /* Quick finished: rank what came back, and send the top of it to the deep
     read. The ranking itself is arithmetic on rows already in hand, so the
     stage is shown briefly rather than faked — what takes the time is the
     deep run it hands off to. */
  useEffect(() => {
    if (intent?.stage !== "quick" || run === null || advancing.current) return;

    if (run.status === "failed") {
      keep(null);
      return;
    }

    if (run.status !== "finished") return;

    advancing.current = true;
    setRanking(true);

    void (async () => {
      try {
        if (shortlistSize === null) await onShortlist(DEFAULT_SHORTLIST);

        const teams = [...shortlistOf(reviews, size, criteriaOf)];

        if (teams.length === 0) {
          /* Nothing scored, so there is nothing to read deeply. The quick
             results stand on their own and the judge takes it from here. */
          keep(null);
          return;
        }

        const went = await onStart("deep", teams);

        if (!went) {
          keep(null);
          return;
        }

        await reload();
        keep({ stage: "deep", seen: runs.map((one) => one.id), quickRun: run.id });
      } finally {
        setRanking(false);
        advancing.current = false;
      }
    })();
  }, [intent, run, reviews, runs, size, shortlistSize, keep, onShortlist, onStart, reload, criteriaOf]);

  /* Deep finished, or failed: the flow is over either way, and the panel below
     is where the judge goes next. */
  useEffect(() => {
    if (intent?.stage !== "deep" || run === null) return;
    if (run.status === "finished" || run.status === "failed") keep(null);
  }, [intent, run, keep]);

  async function begin() {
    setStarting(true);

    try {
      if (shortlistSize === null) await onShortlist(DEFAULT_SHORTLIST);

      const seen = runs.map((one) => one.id);
      const went = await onStart("quick", null);

      if (!went) return;

      await reload();
      keep({ stage: "quick", seen });
    } finally {
      setStarting(false);
    }
  }

  if (!active) {
    return (
      <div className={styles.panel}>
        <button
          type="button"
          className={styles.start}
          disabled={!open || busy || count === 0}
          onClick={() => void begin()}
        >
          <SprintOsFox size={20} />
          <span className={styles.startRule} aria-hidden="true" />
          Shortlist with SprintOS
        </button>

        <p className={styles.startNote}>
          Reads all {count === 1 ? "one project" : `${count} projects`} against this
          hackathon&rsquo;s rubric, ranks them, then reads the source of the top{" "}
          {size} in depth. You can watch each step as it happens, and stop after
          the ranking if that is all you need. It shortlists; it decides nothing.
        </p>
      </div>
    );
  }

  const quickRun = intent?.quickRun === undefined ? null : (runs.find((one) => one.id === intent.quickRun) ?? null);

  return (
    <LivePanel
      intent={intent}
      run={run}
      quickRun={quickRun}
      starting={starting}
      ranking={ranking}
      count={count}
      size={size}
      reviews={reviews}
      trackOf={trackOf}
      onStop={() => keep(null)}
    />
  );
}

type StepState = "waiting" | "live" | "done";

function LivePanel({
  intent,
  run,
  quickRun,
  starting,
  ranking,
  count,
  size,
  reviews,
  trackOf,
  onStop,
}: {
  intent: Intent | null;
  run: AiRun | null;
  quickRun: AiRun | null;
  starting: boolean;
  ranking: boolean;
  count: number;
  size: number;
  reviews: AiReview[];
  trackOf: (team: number) => string;
  onStop: () => void;
}) {
  const stage = intent?.stage ?? "quick";
  const queued = run === null || run.status === "queued" || starting;

  const quickReviews = useMemo(() => reviews.filter((one) => one.stage === "quick"), [reviews]);
  const deepReviews = useMemo(() => reviews.filter((one) => one.stage === "deep"), [reviews]);

  const readingState: StepState = stage === "quick" ? (queued ? "waiting" : "live") : "done";
  const rankingState: StepState =
    stage === "deep" ? "done" : ranking ? "live" : "waiting";
  const deepState: StepState = stage === "deep" ? (queued ? "waiting" : "live") : "waiting";

  const elapsed = useElapsed(run?.requestedAt ?? null);

  /* The feed shows the stage that is moving. Newest first, because the one
     that just landed is the one worth seeing. A hackathon reviewed before
     still holds the rows of that earlier pass until this one overwrites them,
     so only rows written since this run was asked for belong in it. */
  const feed = useMemo(() => {
    const source = stage === "deep" ? deepReviews : quickReviews;
    const since = run === null ? null : new Date(run.requestedAt).getTime();

    return source
      .filter((one) => since !== null && new Date(one.reviewedAt).getTime() >= since)
      .sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))
      .slice(0, 6);
  }, [stage, deepReviews, quickReviews, run]);

  return (
    <div className={`${styles.panel} ${styles.live}`} role="status" aria-live="polite">
      <div className={styles.liveHead}>
        <p className={styles.liveTitle}>
          <SprintOsFox size={22} spinning />
          {stage === "deep" ? `Reading the top ${size} in depth` : `Reading ${count} projects`}
        </p>

        {elapsed !== null && <span className={styles.elapsed}>{elapsed}</span>}
      </div>

      <ol className={styles.steps}>
        {/* Counts come from the run itself, never from the review rows: those
            are one per team and stage, so a second pass over the same
            hackathon would start out looking finished. */}
        <Step
          state={readingState}
          label="Reading every submission against the rubric"
          done={stage === "quick" ? (run?.done ?? 0) : (quickRun?.done ?? 0)}
          total={stage === "quick" ? run?.total || count : quickRun?.total || count}
          pending={stage === "quick" && queued}
          pendingNote="Waiting for the review service to pick this up — it looks about once a minute."
        />

        <Step
          state={rankingState}
          label="Ranking by weighted total, and marking the top of it"
          done={rankingState === "waiting" ? 0 : Math.min(size, quickReviews.length)}
          total={size}
        />

        <Step
          state={deepState}
          label="Reading the shortlisted projects' source code"
          done={stage === "deep" ? (run?.done ?? 0) : 0}
          total={stage === "deep" ? run?.total || size : size}
          pending={stage === "deep" && queued}
          pendingNote="Waiting for the review service to pick this up."
        />
      </ol>

      {feed.length > 0 && (
        <ul className={styles.feed}>
          {feed.map((review) => (
            <li className={styles.feedRow} key={`${review.stage}-${review.team}`}>
              <span>
                Team {review.team}
                {trackOf(review.team) === "" ? "" : ` · ${trackOf(review.team)}`}
                {review.status === "reviewed" ? "" : ` · ${review.status}`}
                {review.weaknesses.some((line) => line.startsWith("Security (")) && (
                  <span className={styles.feedFlag}> · security note</span>
                )}
              </span>

              <span className={styles.feedScore}>
                {review.totalScore === null ? "—" : outOfHundred(review.totalScore).toFixed(1)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <p className={styles.note}>
        SprintOS is advising, not deciding. Nothing here removes a project, and
        no number it writes is a score until a judge signs one.{" "}
        {stage === "quick"
          ? `You can close this page and the reading carries on, but the deep read of the top ${size} is started from this browser: it begins the next time this page is open here.`
          : "You can close this page: the run carries on without it."}
      </p>

      {/* Stopping clears this browser's plan, not the run. During the quick
          stage that also means the deep read is never started, so the button
          says so instead of implying nothing is lost. */}
      <button type="button" className={styles.stop} onClick={onStop}>
        {stage === "quick"
          ? "Stop after this reading — the deep read will not start"
          : "Stop watching — the run keeps going"}
      </button>
    </div>
  );
}

function Step({
  state,
  label,
  done,
  total,
  pending = false,
  pendingNote,
}: {
  state: StepState;
  label: string;
  done: number;
  total: number;
  pending?: boolean;
  pendingNote?: string;
}) {
  const share = total === 0 ? 0 : Math.min(done / total, 1);
  const className =
    state === "live" ? styles.stepLive : state === "done" ? styles.stepDone : styles.stepWaiting;

  return (
    <li className={`${styles.step} ${className}`}>
      <span className={`${styles.bullet} ${state === "live" ? styles.bulletLive : ""}`.trim()}>
        {state === "done" ? "✓" : state === "live" ? "◉" : "○"}
      </span>

      <span>
        {label}
        {state === "live" && pending && pendingNote !== undefined && (
          <span className={styles.count}> — {pendingNote}</span>
        )}
      </span>

      {state !== "waiting" && !pending && (
        <span className={styles.count}>
          {done} of {total}
        </span>
      )}

      {state === "live" && (
        <span className={styles.bar}>
          {pending ? (
            <span className={`${styles.barFill} ${styles.barPending}`} />
          ) : (
            <span className={styles.barFill} style={{ width: `${Math.max(share * 100, 2)}%` }} />
          )}
        </span>
      )}
    </li>
  );
}

/** Minutes and seconds since the run was asked for, ticking. */
function useElapsed(since: string | null): string | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (since === null) return;

    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [since]);

  if (since === null) return null;

  const started = new Date(since).getTime();
  if (Number.isNaN(started)) return null;

  const seconds = Math.max(0, Math.floor((now - started) / 1_000));
  const minutes = Math.floor(seconds / 60);

  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
