"use client";

import { useActionState, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "../components/primitives";
import { applyToOrganize, type Sent } from "./actions";
import { FORMATS, JUDGING, TEAM_SIZES, type Format, type Judging } from "../../lib/organizing";

/**
 * What we need before deciding whether somebody runs events here.
 *
 * Each field is a question a reviewer would otherwise have to write an email
 * to ask. Choices with a handful of answers are pills rather than lists to
 * open, and dates come from a calendar, so most of the form is pressed rather
 * than typed.
 *
 * No help text under the boxes. The labels say what goes in them, and the one
 * thing a reader could get wrong is said only when an answer is wrong.
 *
 * The same component is the whole of the modal and the whole of the page,
 * because a form that exists twice is a form that disagrees with itself
 * eventually.
 */

const START: Sent = { ok: false, message: null };

export function ApplicationForm({
  email,
  onSent,
}: {
  /** The address the account signed in with, offered as the one to write back to. */
  email: string | null;
  /** The modal uses this to change what it is showing. The page does not need it. */
  onSent?: () => void;
}) {
  const [state, act, sending] = useActionState(applyToOrganize, START);
  const [format, setFormat] = useState<Format>("online");
  const [teamSize, setTeamSize] = useState("4");
  const [judging, setJudging] = useState<Judging>("judges");
  const [ready, setReady] = useState("");
  const [startsOn, setStartsOn] = useState("");

  const today = new Date().toISOString().slice(0, 10);

  if (state.ok) {
    return (
      <div className="grid gap-5">
        <p className="text-[1.125rem] leading-relaxed text-ink">
          Sent. You will get a notification here once we decide.
        </p>

        {onSent !== undefined && (
          <div>
            <Button type="button" intent="quiet" onClick={onSent}>
              Close
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <form action={act} className="grid max-w-[48rem] gap-12">
      <Group title="About you">
        <Field name="organization" label="Company name or your name" placeholder="Acme" />

        <Field
          name="contactEmail"
          label="Contact email"
          type="email"
          defaultValue={email ?? ""}
          placeholder="you@example.com"
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <Field name="link" label="Website" placeholder="https://" />
          <Field name="xHandle" label="X" placeholder="username" icon={<span className="text-ink-faint">@</span>} />
        </div>
      </Group>

      <Group title="The event">
        <Field name="eventName" label="Event name" placeholder="Acme Hack" />

        <Pills
          name="format"
          label="Format"
          value={format}
          onChange={(value) => setFormat(value as Format)}
          options={FORMATS.map((one) => ({ value: one.id, label: one.label }))}
        />

        {format !== "online" && <Field name="city" label="City" placeholder="Istanbul" />}

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            name="startsOn"
            label="Start date"
            type="date"
            min={today}
            onChange={setStartsOn}
          />
          <Field name="endsOn" label="End date" type="date" min={startsOn || today} />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field name="participantsEstimate" label="Expected hackers" placeholder="150" inputMode="numeric" />
          <Field
            name="prizeEstimate"
            label="Prize pool (USD)"
            placeholder="10,000"
            inputMode="numeric"
            icon={<span className="text-ink-faint">$</span>}
          />
        </div>

        <label className="flex w-fit cursor-pointer items-center gap-3 text-[0.9375rem] font-semibold text-ink">
          <input
            type="checkbox"
            name="soloAllowed"
            value="yes"
            className="size-5 cursor-pointer rounded-[0.375rem] accent-ink"
          />
          Solo hackers can join
        </label>

        <Pills
          name="teamSize"
          label="Max team size"
          value={teamSize}
          onChange={setTeamSize}
          options={TEAM_SIZES.map((size) => ({ value: String(size), label: String(size) }))}
        />

      </Group>

      <Group title="Judging">
        <Pills
          name="judging"
          label="How are winners picked?"
          value={judging}
          onChange={(value) => setJudging(value as Judging)}
          options={JUDGING.map((one) => ({ value: one.id, label: one.label }))}
        />

        {judging !== "community" && (
          <Pills
            name="judgesReady"
            label="Are your judges ready?"
            value={ready}
            onChange={setReady}
            options={[
              { value: "yes", label: "Yes" },
              { value: "no", label: "Not yet" },
            ]}
          />
        )}
      </Group>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={sending}>
          {sending ? "Sending" : "Send application"}
        </Button>

        {state.message !== null && (
          <p className="text-[0.9375rem] leading-relaxed text-broken" role="status">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-6">
      <h2 className="text-[1.5rem] font-bold leading-tight text-ink">{title}</h2>
      {children}
    </section>
  );
}

/** A handful of answers as pills, one of which is in force. */
function Pills({
  name,
  label,
  value,
  onChange,
  options,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-[0.9375rem] font-semibold text-ink">{label}</legend>

      <div className="flex w-fit flex-wrap items-center gap-1 rounded-full bg-paper-sunk p-1 ring-1 ring-inset ring-ink/15">
        {options.map((option) => (
          <label
            key={option.value}
            className={`cursor-pointer rounded-full px-4 py-1.5 text-[0.9375rem] transition-colors duration-150 ease-settle ${
              value === option.value ? "bg-ink font-semibold text-paper" : "text-ink-soft hover:text-ink"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Field({
  name,
  label,
  defaultValue,
  placeholder,
  inputMode,
  type = "text",
  min,
  icon,
  onChange,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  inputMode?: "numeric";
  type?: "text" | "email" | "date";
  min?: string;
  icon?: ReactNode;
  onChange?: (value: string) => void;
}) {
  return (
    <label className="grid gap-2">
      <span className="text-[0.9375rem] font-semibold text-ink">{label}</span>

      <div className="flex h-12 items-center gap-2 rounded-[0.875rem] bg-paper px-4 ring-1 ring-inset ring-ink/80 transition-shadow duration-150 ease-settle focus-within:ring-2 focus-within:ring-ink">
        {icon !== undefined && <span className="grid place-items-center text-[1rem]">{icon}</span>}

        <input
          name={name}
          type={type}
          min={min}
          defaultValue={defaultValue}
          placeholder={placeholder}
          inputMode={inputMode}
          autoComplete="off"
          onChange={onChange === undefined ? undefined : (event) => onChange(event.target.value)}
          className="min-w-0 flex-1 bg-transparent text-[1rem] text-ink outline-none placeholder:text-ink-faint"
        />
      </div>
    </label>
  );
}
