"use client";

import { useEffect, useState, type ReactNode } from "react";

import { ApplicationForm } from "../organize/form";
import { ButtonLink } from "./primitives";
import { CommitButton } from "./commit-button";
import { Modal, ModalClose } from "./modal";
import { myStanding } from "../organize/actions";
import { FORMATS, type Application, type Standing } from "../../lib/organizing";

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

      <Modal open={open} onClose={() => setOpen(false)} title="Run a hackathon">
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
      <Panel
        title="Run a hackathon"
        line="Approval is attached to an account, so there has to be one first. It takes a click."
      >
        <ButtonLink href="/login?next=%2Forganize">Sign in to apply</ButtonLink>
      </Panel>
    );
  }

  if (standing.status === "pending" && standing.application !== null) {
    return <Sent application={standing.application} />;
  }

  if (standing.status === "approved" && standing.application !== null) {
    return (
      <Sent application={standing.application}>
        <ButtonLink href="/create">Create a hackathon</ButtonLink>
      </Sent>
    );
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h2 className="display text-[1.5rem]">Run a hackathon</h2>

        {/* Said once, at the top, rather than as a line under each field. What
            a reader needs before typing is why they are being asked at all. */}
        <p className="text-[1rem] leading-relaxed text-ink-soft">
          {standing.status === "rejected"
            ? "You can apply again whenever something has changed."
            : "Tell us what you want to run. We answer by hand."}
        </p>

      </div>

      {standing.status === "rejected" && standing.application !== null && (
        <Sent application={standing.application} />
      )}

      <ApplicationForm email={standing.email} onSent={onDone} />
    </div>
  );
}

function Panel({
  title,
  line,
  children,
}: {
  title: string;
  line: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <h2 className="display text-[1.5rem]">{title}</h2>

        <p className="text-[1rem] leading-relaxed text-ink-soft">{line}</p>
      </div>

      {children !== undefined && <div>{children}</div>}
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
    next: "You can create hackathons now. The rules you write are frozen when you lock them.",
  },
  rejected: {
    label: "Not approved",
    dot: "bg-danger",
    pill: "bg-danger/10 text-danger",
    next: "You can apply again below whenever something has changed.",
  },
} as const;

/**
 * The application somebody already sent, shown back to them.
 *
 * A line saying "in the queue" left people unsure whether they had applied at
 * all, or with what. Showing the answers themselves, where it stands and what
 * comes next settles all three without anybody having to write in and ask.
 */
function Sent({ application, children }: { application: Application; children?: ReactNode }) {
  const status = STATUS[application.status];
  const decided = application.status !== "pending";

  const steps = [
    { name: "Submitted", done: true },
    { name: "In review", done: decided, current: !decided },
    { name: decided ? status.label : "Decision", done: decided },
  ];

  const format = FORMATS.find((one) => one.id === application.format)?.label ?? null;

  const facts: [string, string | null][] = [
    ["Organization", application.organization],
    ["Format", format === null ? null : application.city === null ? format : `${format}, ${application.city}`],
    ["When", application.eventWindow],
    ["Prize pool", `$${application.prizeEstimate.toLocaleString("en-US")}`],
    ["Expected hackers", application.participantsEstimate.toLocaleString("en-US")],
    ["Contact", application.contactEmail],
    ["Link", application.link],
  ];

  return (
    <div className="w-full max-w-[48rem] overflow-hidden rounded-[1rem] bg-paper ring-1 ring-inset ring-rule">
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

        <ol className="flex items-center gap-2" aria-label="Progress">
          {steps.map((step, index) => (
            <li key={step.name} className="flex flex-1 items-center gap-2 last:flex-none">
              <span className="flex items-center gap-2 whitespace-nowrap text-[0.875rem]">
                <span
                  aria-hidden
                  className={`grid size-5 place-items-center rounded-full text-[0.6875rem] font-bold ${
                    step.done
                      ? "bg-ink text-paper"
                      : "current" in step && step.current
                        ? "bg-paper text-ink ring-2 ring-inset ring-ink"
                        : "bg-paper-sunk text-ink-faint ring-1 ring-inset ring-rule"
                  }`}
                >
                  {step.done ? "✓" : index + 1}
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
      </div>

      <dl className="grid border-t border-rule sm:grid-cols-2">
        {facts
          .filter((fact): fact is [string, string] => fact[1] !== null && fact[1].length > 0)
          .map(([label, value]) => (
            <div key={label} className="min-w-0 border-b border-rule px-6 py-3.5 sm:px-7 sm:odd:border-r">
              <dt className="text-[0.8125rem] text-ink-faint">{label}</dt>
              <dd className="mt-0.5 truncate text-[0.9375rem] text-ink">{value}</dd>
            </div>
          ))}
      </dl>

      <div className="-mt-px grid gap-4 border-t border-rule bg-paper-sunk px-6 py-5 sm:px-7">
        {application.decisionNote !== null && application.status === "rejected" && (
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
