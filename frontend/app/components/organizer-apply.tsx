"use client";

import { useEffect, useState, type ReactNode } from "react";

import { ApplicationForm } from "../organize/form";
import { ButtonLink } from "./primitives";
import { CommitButton } from "./commit-button";
import { Confetti } from "./confetti";
import { Modal, ModalClose } from "./modal";
import { myStanding } from "../organize/actions";
import { FORMATS, JUDGING, type Application, type Standing } from "../../lib/organizing";

/**
 * The way in for somebody who wants to run an event rather than enter one.
 *
 * The site had no such way in at all. `/create` existed, nothing linked to it,
 * and nothing stopped whoever found it, so both halves of the problem were open
 * at once: the person who wanted to organize could not find the door, and the
 * person who should not have gone through it was not stopped.
 *
 * This is the door. It opens over whatever page somebody was reading, because
 * they are in the middle of being persuaded and a navigation would end that.
 *
 * What the panel shows depends on where the reader already stands, and all four
 * states are real. Signing in first is not a formality: approval is a row
 * attached to an account, so there has to be an account for it to attach to.
 */

export function ApplyTrigger({
  className,
  children,
  appearance = "plain",
}: {
  className?: string;
  appearance?: "plain" | "specular";
  /** Drawn by the caller, because the landing card and the footer link are not the same object. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [standing, setStanding] = useState<Standing | null>(null);

  /* Asked for on the first open and then kept. The trigger sits in the layout's
     footer, so reading the session to render it would cost every page in the
     product its static render for a panel almost nobody opens. */
  useEffect(() => {
    if (!open || standing !== null) {
      return;
    }

    let live = true;

    void myStanding().then((now) => {
      if (live) {
        setStanding(now);
      }
    });

    return () => {
      live = false;
    };
  }, [open, standing]);

  return (
    <>
      {appearance === "specular" ? (
        <CommitButton size="lg" prominent onClick={() => setOpen(true)} className={className}>
          {children}
        </CommitButton>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={className}>
          {children}
        </button>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Organizer application">
        <ModalClose onClose={() => setOpen(false)} />

        <ApplyPanel standing={standing} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}

/**
 * The panel's contents, which are also the whole of `/organize`.
 *
 * Shared rather than written twice, so the two cannot drift into saying
 * different things about the same account. The page hands it a standing it read
 * on the server and never sees the waiting state; the modal hands it null until
 * the answer arrives.
 */
export function ApplyPanel({
  standing,
  onDone,
}: {
  standing: Standing | null;
  /** Present inside the modal, absent on the page, which has nothing to close. */
  onDone?: () => void;
}) {
  if (standing === null) {
    /* A line rather than a spinner. The panel is already the size it will be
       and the wait is one request long; a spinner would be a second thing
       moving on a surface that just moved. */
    return <p className="label text-ink-faint">One moment</p>;
  }

  if (!standing.signedIn) {
    return (
      <div className="grid gap-5">
        <p className="text-[1.125rem] text-ink">Sign in to send your application.</p>
        <div>
          <ButtonLink href="/login?next=%2Forganize">Sign in to apply</ButtonLink>
        </div>
      </div>
    );
  }

  if (standing.status === "pending" && standing.application !== null) {
    return <Sent application={standing.application} />;
  }

  if (standing.status === "approved" && standing.application !== null) {
    return (
      <div className="grid gap-8">
        <Congratulations id={standing.application.id} />
        <Sent application={standing.application} />
      </div>
    );
  }

  return (
    <div className="grid gap-10">
      {standing.status === "rejected" && standing.application !== null && (
        <Sent application={standing.application} />
      )}

      <ApplicationForm email={standing.email} onSent={onDone} />
    </div>
  );
}

/**
 * The approval, celebrated. Confetti once per application in this browser, so
 * coming back to the page later does not throw it again.
 */
function Congratulations({ id }: { id: string }) {
  const [party, setParty] = useState(false);

  useEffect(() => {
    const key = `stelhacks:celebrated:${id}`;

    if (window.localStorage.getItem(key) === null) {
      window.localStorage.setItem(key, "1");
      setParty(true);
    }
  }, [id]);

  return (
    <div className="w-full max-w-[48rem] rounded-[1rem] bg-verified/10 p-6 ring-1 ring-inset ring-verified/40 sm:p-7">
      {party && <Confetti />}

      <p className="text-[2rem] leading-tight font-bold text-ink">Congratulations! 🎉</p>
      <p className="mt-2 text-[1.0625rem] leading-relaxed text-ink-soft">
        You are approved. Go create your hackathon.
      </p>

      <div className="mt-5">
        <ButtonLink href="/create">Create your hackathon</ButtonLink>
      </div>
    </div>
  );
}

const STATUS = {
  pending: {
    label: "In review",
    dot: "bg-signal-deep",
    pill: "bg-signal/20 text-signal-ink",
    next: "We read every application by hand. The bell at the top of the page will tell you when it is decided.",
  },
  approved: {
    label: "Approved",
    dot: "bg-verified",
    pill: "bg-verified/12 text-verified",
    next: "The rules you write are frozen when you lock them.",
  },
  rejected: {
    label: "Not approved",
    dot: "bg-danger",
    pill: "bg-danger/10 text-danger",
    next: "You can apply again below whenever something has changed.",
  },
} as const;

/** Sent, being read, answered: where an application has got to. */
function Steps({ status }: { status: Application["status"] }) {
  const decided = status !== "pending";
  const refused = status === "rejected";

  const steps = [
    { name: "Submitted", done: true },
    { name: "In review", done: decided, current: !decided },
    { name: decided ? STATUS[status].label : "Decision", done: decided },
  ];

  return (
    <ol className="flex items-center gap-2" aria-label="Progress">
      {steps.map((step, index) => (
        <li key={step.name} className="flex flex-1 items-center gap-2 last:flex-none">
          <span className="flex items-center gap-2 whitespace-nowrap text-[0.875rem]">
            <span
              aria-hidden
              className={`grid size-5 place-items-center rounded-full text-[0.6875rem] font-bold ${
                step.done
                  ? refused && index === steps.length - 1 ? "bg-danger text-paper" : "bg-ink text-paper"
                  : "current" in step && step.current
                    ? "bg-paper text-ink ring-2 ring-inset ring-ink"
                    : "bg-paper-sunk text-ink-faint ring-1 ring-inset ring-rule"
              }`}
            >
              {!step.done ? index + 1 : refused && index === steps.length - 1 ? "×" : "✓"}
            </span>
            <span className={step.done || ("current" in step && step.current) ? "text-ink" : "text-ink-faint"}>
              {step.name}
            </span>
          </span>

          {index < steps.length - 1 && (
            <span aria-hidden className={`h-px flex-1 ${step.done ? "bg-ink" : "bg-rule"}`} />
          )}
        </li>
      ))}
    </ol>
  );
}

/**
 * The same application on its sender's own profile, small.
 *
 * Only ever drawn for the person who sent it. The database hands an
 * application to nobody else, and being turned down is not a thing a public
 * page says about somebody.
 */
export function ApplicationProgress({ application }: { application: Application }) {
  const status = STATUS[application.status];

  return (
    <section
      aria-label="Your organizer application"
      className="mb-10 grid gap-5 rounded-[1.25rem] bg-paper p-6 ring-1 ring-rule"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.875rem] text-ink-soft">Organizer application · only you see this</p>
          <h2 className="mt-1 truncate text-[1.25rem]">{application.eventName}</h2>
        </div>

        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[0.8125rem] font-semibold ${status.pill}`}>
          <span aria-hidden className={`size-2 rounded-full ${status.dot}`} />
          {status.label}
        </span>
      </div>

      <Steps status={application.status} />

      {application.decisionNote !== null && application.status !== "pending" && (
        <p className="text-[0.9375rem] leading-relaxed text-ink">
          <span className="font-semibold">Our note: </span>
          {application.decisionNote}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {application.status === "approved" && (
          <ButtonLink size="sm" href="/create">
            Create a hackathon
          </ButtonLink>
        )}
        <ButtonLink size="sm" intent="quiet" href="/organize">
          {application.status === "rejected" ? "Apply again" : "View application"}
        </ButtonLink>
      </div>
    </section>
  );
}

/**
 * The application somebody already sent, shown back to them.
 *
 * A line saying "in the queue" left people unsure whether they had applied at
 * all, or with what. Showing the answers themselves, where it stands and what
 * comes next settles all three without anybody having to write in and ask.
 */
function Sent({ application, children }: { application: Application; children?: ReactNode }) {
  const status = STATUS[application.status];
  const format = FORMATS.find((one) => one.id === application.format)?.label ?? null;

  const judging = JUDGING.find((one) => one.id === application.judging)?.label ?? null;

  const facts: [string, string | null][] = [
    ["Organizer", application.organization],
    ["Format", format === null ? null : application.city === null ? format : `${format}, ${application.city}`],
    ["When", application.eventWindow],
    ["Prize pool", `$${application.prizeEstimate.toLocaleString("en-US")}`],
    [
      "Max team size",
      application.teamSize === null
        ? null
        : `${application.teamSize}${application.soloAllowed === true ? ", solo allowed" : ""}`,
    ],
    ["Winners picked by", judging],
    ["Contact", application.contactEmail],
    ["Website", application.link],
    ["X", application.xHandle === null ? null : `@${application.xHandle}`],
  ];

  return (
    <div className="w-full max-w-[48rem] overflow-hidden rounded-[1rem] bg-paper ring-1 ring-inset ring-ink/80">
      <div className="grid gap-5 p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[0.8125rem] font-semibold ${status.pill}`}>
            <span aria-hidden className={`size-2 rounded-full ${status.dot}`} />
            {status.label}
          </span>

          <span className="text-[0.875rem] text-ink-faint">Submitted {when(application.submittedAt)}</span>
        </div>

        <div>
          <p className="text-[0.875rem] text-ink-soft">Your application</p>
          <h2 className="mt-1 text-[1.5rem] leading-snug">{application.eventName}</h2>
        </div>

        <Steps status={application.status} />
      </div>

      <dl className="grid border-t border-ink/80 sm:grid-cols-2">
        {facts
          .filter((fact): fact is [string, string] => fact[1] !== null && fact[1].length > 0)
          .map(([label, value]) => (
            <div key={label} className="min-w-0 border-b border-ink/80 px-6 py-3.5 sm:px-7 sm:odd:border-r">
              <dt className="text-[0.8125rem] font-semibold text-ink">{label}</dt>
              <dd className="mt-0.5 truncate text-[0.9375rem] text-ink-soft">{value}</dd>
            </div>
          ))}
      </dl>

      <div className="-mt-px grid gap-4 border-t border-ink/80 bg-paper-sunk px-6 py-5 sm:px-7">
        {application.decisionNote !== null && application.status !== "pending" && (
          <p className="text-[0.9375rem] leading-relaxed text-ink">
            <span className="font-semibold">Our note: </span>
            {application.decisionNote}
          </p>
        )}

        <p className="text-[0.9375rem] leading-relaxed text-ink-soft">{status.next}</p>

        {children !== undefined && <div>{children}</div>}
      </div>
    </div>
  );
}

function when(iso: string): string {
  const date = new Date(iso);

  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}
