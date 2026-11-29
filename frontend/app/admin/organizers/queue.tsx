"use client";

import { useState, useTransition } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";

import { Button } from "../../components/primitives";
import { FORMATS, JUDGING, TIERS, type Application, type Tier } from "../../../lib/organizing";
import { answer } from "./actions";

/**
 * The queue somebody works through.
 *
 * Drawn in the editorial voice rather than the spec one, and the choice is not
 * cosmetic. The spec components are the chain speaking: digests, phases,
 * ledgers, things a stranger can check. An application is a person writing to
 * us and a person answering, none of it on chain and none of it checkable by
 * anybody else. Dressing it as a specification would be the interface claiming a
 * kind of authority this decision does not have.
 *
 * A refusal needs words and the approve button needs a tier, and both are
 * refused here before the request rather than after. The tier is what the
 * eventual fee will be read from, so approving without choosing one would leave
 * an organizer whose terms nobody ever agreed.
 */

type Shown = "all" | "pending" | "approved" | "rejected";

const SHOWN: { value: Shown; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Waiting" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Refused" },
];

export function Queue({ applications }: { applications: Application[] }) {
  const [shown, setShown] = useState<Shown>("all");
  const still = useReducedMotion();

  /* Numbered in the order they arrived, so an application keeps its number
     whichever filter is on and after it has been answered. */
  const numbered = [...applications]
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
    .map((application, index) => ({ application, number: index + 1 }));

  const listed = numbered
    .filter(({ application }) => shown === "all" || application.status === shown)
    .sort((a, b) => order(a.application) - order(b.application) || b.number - a.number);

  const count = (value: Shown) =>
    value === "all" ? applications.length : applications.filter((one) => one.status === value).length;

  return (
    <div>
      <div className="flex w-fit flex-wrap items-center gap-0.5 rounded-full bg-paper-sunk p-1 ring-1 ring-inset ring-rule">
        {SHOWN.map((one) => {
          const chosen = shown === one.value;

          return (
            <button
              key={one.value}
              type="button"
              onClick={() => setShown(one.value)}
              aria-pressed={chosen}
              className={`relative rounded-full px-3.5 py-1.5 text-[0.875rem] transition-colors duration-150 ease-settle ${
                chosen ? "font-semibold text-paper" : "text-ink-soft hover:text-ink"
              }`}
            >
              {chosen && (
                <motion.span
                  aria-hidden
                  layoutId="chosen-application-status"
                  className="absolute inset-0 rounded-full bg-ink shadow-[0_2px_8px_rgb(0_0_0/0.12)]"
                  transition={still ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 38, mass: 0.6 }}
                />
              )}
              <span className="relative">
                {one.label} <span className={chosen ? "text-paper/70" : "text-ink-faint"}>{count(one.value)}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 border-t border-rule">
        {listed.map(({ application, number }) => (
          <Row key={application.id} application={application} number={number} />
        ))}
      </div>

      {listed.length === 0 && (
        <p className="mt-8 text-[1rem] leading-relaxed text-ink-soft">
          {applications.length === 0 ? "Nobody has applied yet." : "Nothing here."}
        </p>
      )}
    </div>
  );
}

/* Waiting first, because those are the ones somebody has to act on. */
function order(application: Application): number {
  return application.status === "pending" ? 0 : 1;
}

const BADGE = {
  pending: { label: "Waiting", className: "bg-signal/20 text-signal-ink", mark: null },
  approved: { label: "Approved", className: "bg-verified/12 text-verified", mark: "✓" },
  rejected: { label: "Refused", className: "bg-danger/10 text-danger", mark: "×" },
} as const;

function Row({ application, number }: { application: Application; number: number }) {
  const router = useRouter();
  /* Small events are usually community ones, so that is where the choice starts. */
  const [tier, setTier] = useState<Tier>(application.prizeEstimate < 5000 ? "community" : "standard");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [working, start] = useTransition();

  function decide(verdict: "approved" | "rejected") {
    setProblem(null);

    start(async () => {
      const result = await answer(application.id, verdict, tier, note);

      if (result.ok) {
        setNote("");
        /* The list is rendered on the server, so the page is asked again rather
           than the row being edited in place. One source for what the queue
           currently is. */
        router.refresh();
      } else {
        setProblem(result.message);
      }
    });
  }

  const pending = application.status === "pending";

  return (
    <div className="border-b border-rule py-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="flex items-baseline gap-3 text-[1.3125rem] text-ink">
          <span className="tabular text-[1rem] font-semibold text-ink-faint">#{number}</span>
          {application.organization}
        </h2>

        <span
          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[0.9375rem] font-semibold ${BADGE[application.status].className}`}
        >
          {BADGE[application.status].mark !== null ? (
            <span aria-hidden className="text-[1rem] font-bold leading-none">{BADGE[application.status].mark}</span>
          ) : (
            <span aria-hidden className="size-2 rounded-full bg-signal-deep" />
          )}
          {BADGE[application.status].label}
        </span>
      </div>

      {/* The four facts a reviewer actually decides on, on one line, so two
          applications can be compared without opening either. */}
      <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
        <Fact name="Event">{application.eventName}</Fact>
        <Fact name="When">{application.eventWindow}</Fact>
        {application.format !== null && (
          <Fact name="Format">
            {FORMATS.find((one) => one.id === application.format)?.label}
            {application.city !== null ? `, ${application.city}` : ""}
          </Fact>
        )}
        <Fact name="Prize">{dollars(application.prizeEstimate)}</Fact>
        <Fact name="Hackers">{application.participantsEstimate.toLocaleString("en-US")}</Fact>
        {application.teamSize !== null && (
          <Fact name="Team size">
            Up to {application.teamSize}
            {application.soloAllowed === true ? ", solo allowed" : ""}
          </Fact>
        )}
        {application.judging !== null && (
          <Fact name="Judging">
            {JUDGING.find((one) => one.id === application.judging)?.label}
            {application.judgesReady === null ? "" : application.judgesReady ? ", ready" : ", not ready"}
          </Fact>
        )}
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.9375rem] text-ink-soft">
        <a href={`mailto:${application.contactEmail}`} className="hover:text-ink">
          {application.contactEmail}
        </a>

        {application.link !== null && (
          <a
            href={application.link}
            target="_blank"
            rel="noreferrer"
            className="truncate hover:text-ink"
          >
            {application.link.replace(/^https?:\/\//, "")}
          </a>
        )}

        {application.xHandle !== null && (
          <a
            href={`https://x.com/${application.xHandle}`}
            target="_blank"
            rel="noreferrer"
            className="hover:text-ink"
          >
            @{application.xHandle}
          </a>
        )}
      </div>

      {!pending && application.decisionNote !== null && (
        <p className="mt-4 max-w-[42rem] text-[0.9375rem] leading-relaxed text-ink-soft">
          {application.decisionNote}
        </p>
      )}

      {pending && (
        <div className="mt-6 grid gap-4">
          {/* The tier is picked before the approval rather than after, because
              afterwards there is nowhere to put it: the grant is written in the
              same transaction as the answer. */}
          <div className="grid gap-2">
          <span className="text-[0.9375rem] font-semibold text-ink">Fee plan</span>
          <div className="flex flex-wrap gap-2">
            {TIERS.map((one) => (
              <button
                key={one.id}
                type="button"
                title={one.note}
                onClick={() => setTier(one.id)}
                aria-pressed={tier === one.id}
                className={`label h-8 rounded-full px-3.5 transition-colors duration-150 ease-settle ${
                  tier === one.id
                    ? "bg-ink text-paper"
                    : "bg-paper-sunk text-ink-soft ring-1 ring-inset ring-rule hover:text-ink"
                }`}
              >
                {one.name}
              </button>
            ))}
          </div>
          </div>

          {/* One message for either answer. It goes to the applicant by mail
              and as a notification on the site, so it is written to them. */}
          <label className="grid max-w-[40rem] gap-2">
            <span className="text-[0.9375rem] font-semibold text-ink">Message to the applicant</span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Required when refusing, optional when approving"
              maxLength={500}
              rows={3}
              className="resize-y rounded-[0.875rem] bg-paper p-3.5 text-[1rem] leading-relaxed text-ink ring-1 ring-inset ring-ink/80 outline-none transition-shadow duration-150 ease-settle placeholder:text-ink-faint focus:ring-2 focus:ring-ink"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" disabled={working} onClick={() => decide("approved")}>
              {working ? "Saving" : "Approve"}
            </Button>

            <Button
              size="sm"
              intent="danger"
              disabled={working || note.trim().length === 0}
              onClick={() => decide("rejected")}
            >
              Refuse
            </Button>
          </div>
        </div>
      )}

      {problem !== null && (
        <p className="mt-4 text-[0.9375rem] leading-relaxed text-broken" role="status">
          {problem}
        </p>
      )}
    </div>
  );
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[0.8125rem] font-semibold text-ink">{name}</dt>
      <dd className="mt-1 text-[1rem] text-ink">{children}</dd>
    </div>
  );
}

/* Whole dollars. The estimate is somebody's guess and rendering it to the cent
   would give it a precision it does not have. */
function dollars(amount: number): string {
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}
