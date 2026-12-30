import type { SupabaseClient } from "@supabase/supabase-js";

import { momentIn, offsetOf } from "./time-zone";

/**
 * Who may run a hackathon here, and how somebody asks to be one of them.
 *
 * Distinct from `organizer.ts`, which is about proving that an account holds
 * the address a particular hackathon already names as its organizer. That is a
 * question about an event. This is the question asked before any event exists,
 * and the two are kept apart because conflating them is what would let a person
 * who has been approved to run events edit somebody else's, or the reverse.
 *
 * The gate lives off chain and says so. Anybody can deploy a copy of the core
 * contract; what is decided here is only who appears on this site, which is a
 * thing we are entitled to decide and the ledger is not.
 */

/**
 * What was agreed with an organizer, recorded when the application is answered.
 *
 * The tier names a base rate rather than holding one. The create page combines
 * it with the final prize total, then writes the resulting rate into the
 * constitution, which is hashed and frozen along with everything else. Nothing
 * consults this file again afterwards, settlement included.
 *
 * That one-way trip is the point. A cut looked up from our tables at payout time
 * would be a number we could still move after people had entered and built, and
 * charging it would be the platform breaking exactly the promise the frozen
 * rules exist to make.
 */
export type Tier = "community" | "standard" | "annual";

/* The grant row still records a tier, but nothing reads a rate from it any
   more: every event pays by its prize total alone. Approvals write "standard". */
const TIER_IDS: Tier[] = ["community", "standard", "annual"];

export function isTier(value: string): value is Tier {
  return TIER_IDS.includes(value as Tier);
}

/** Five thousand dollars, expressed in the same seven-decimal units as form amounts. */
export const FEE_THRESHOLD_DOLLAR_UNITS = BigInt(5_000) * BigInt(10_000_000);

/** Where the platform fee is paid. The same address is compiled into
    `hackathon-core`, which refuses any other at or above the threshold. */
export const PLATFORM_FEE_COLLECTOR = "GD6VIYOQ6XZRAKQDOI2SSPD7VVJCB6U2G67NIYDMWNTFQQVVVM5RWZKF";

/** The platform rate, in basis points, for an event at or above the threshold. */
export const PLATFORM_FEE_BPS = 500;

/**
 * The platform fee for an event, from its prize total alone.
 *
 * Under five thousand dollars an event is free; from five thousand up it pays
 * five percent, added on top of the prizes rather than taken from them. The
 * result is written into the constitution at creation and frozen with it, so
 * changing this rule never reaches an event that already exists.
 */
export function feeBpsForPrize(prizeDollars: bigint): number {
  return prizeDollars >= FEE_THRESHOLD_DOLLAR_UNITS ? PLATFORM_FEE_BPS : 0;
}

/**
 * Whether a hackathon's frozen rules carry the fee its prize table owes.
 *
 * The current contract refuses anything else, but code uploaded before it does
 * not, and anybody can deploy that code directly. This is what keeps such an
 * event off our listing rather than on it for free.
 */
export function feeHonoured(rules: {
  total: bigint;
  platformFeeBps: number;
  platformFeeCollector: string | null;
}): boolean {
  if (rules.total < FEE_THRESHOLD_DOLLAR_UNITS) {
    return true;
  }

  return (
    rules.platformFeeBps === PLATFORM_FEE_BPS &&
    rules.platformFeeCollector === PLATFORM_FEE_COLLECTOR
  );
}

/** Which tier the reader was granted, or none if they were not granted one. */
export async function tierOf(db: SupabaseClient, userId: string): Promise<Tier | null> {
  const { data } = await db
    .from("organizer_grants")
    .select("tier")
    .eq("account", userId)
    .maybeSingle();

  const tier = data === null ? null : String((data as Record<string, unknown>)["tier"] ?? "");

  return tier !== null && isTier(tier) ? tier : null;
}

export type Status = "pending" | "approved" | "rejected";

/**
 * Where one reader stands, which is everything the door needs to know.
 *
 * Gathered once per render and handed to whichever surface is drawing the way
 * in. Four states and each changes what the panel says: no account yet, asked
 * and waiting, refused, or through. A panel that knew only whether somebody was
 * signed in would offer the form again to somebody already in the queue.
 */
export interface Standing {
  signedIn: boolean;
  /** Offered as the address to write back to. */
  email: string | null;
  /** Their most recent application, or none. */
  status: Status | null;
  /** Why it was refused, when it was. */
  note: string | null;
  /** What they sent, so the page can show it back to them. */
  application: Application | null;
}

export interface Application {
  id: string;
  applicant: string;
  organization: string;
  contactEmail: string;
  link: string | null;
  eventName: string;
  eventWindow: string;
  /** US dollars, so two applications can be compared. */
  prizeEstimate: number;
  /** How it will be held. Null on applications from before it was asked. */
  format: Format | null;
  city: string | null;
  xHandle: string | null;
  startsOn: string | null;
  endsOn: string | null;
  teamSize: number | null;
  soloAllowed: boolean | null;
  judging: Judging | null;
  submittedAt: string;
  status: Status;
  decisionNote: string | null;
}

const COLUMNS =
  "id, applicant, organization, contact_email, link, event_name, event_window, prize_estimate, submitted_at, status, decision_note";

/* The same, with the format columns, which arrive in a later migration. Asked
   for first and dropped when the database is a migration behind, so the queue
   still reads rather than coming back empty. */
const DRESSED = `${COLUMNS}, format, city, x_handle, starts_on, ends_on, team_size, solo_allowed, judging`;

export type Format = "online" | "in_person" | "hybrid";

export const FORMATS: { id: Format; label: string }[] = [
  { id: "online", label: "Online" },
  { id: "in_person", label: "In person" },
  { id: "hybrid", label: "Hybrid" },
];

export function isFormat(value: string): value is Format {
  return FORMATS.some((format) => format.id === value);
}

export type Judging = "judges" | "community" | "both";

export const JUDGING: { id: Judging; label: string }[] = [
  { id: "judges", label: "Judges" },
  { id: "community", label: "Community vote" },
  { id: "both", label: "Both" },
];

export function isJudging(value: string): value is Judging {
  return JUDGING.some((one) => one.id === value);
}

/** Team sizes the form offers. Whether one person may enter alone is asked separately. */
export const TEAM_SIZES = [2, 3, 4, 5, 6] as const;

/** How many applications are waiting, for the badge a reviewer sees. */
/**
 * When each waiting application arrived. The menu badge counts only the ones
 * newer than the reviewer's last look at the queue, so opening it clears the
 * badge even while something is still waiting.
 */
export async function pendingSince(db: SupabaseClient): Promise<string[]> {
  const { data } = await db
    .from("organizer_applications")
    .select("submitted_at")
    .eq("status", "pending");

  return (data ?? []).map((row) => String(row.submitted_at ?? ""));
}

function shape(row: Record<string, unknown>): Application {
  return {
    id: String(row["id"] ?? ""),
    applicant: String(row["applicant"] ?? ""),
    organization: String(row["organization"] ?? ""),
    contactEmail: String(row["contact_email"] ?? ""),
    link: text(row["link"]),
    eventName: String(row["event_name"] ?? ""),
    eventWindow: String(row["event_window"] ?? ""),
    prizeEstimate: Number(row["prize_estimate"] ?? 0),
    format: isFormat(String(row["format"] ?? "")) ? (row["format"] as Format) : null,
    city: text(row["city"]),
    xHandle: text(row["x_handle"]),
    startsOn: text(row["starts_on"]),
    endsOn: text(row["ends_on"]),
    teamSize: typeof row["team_size"] === "number" ? row["team_size"] : null,
    soloAllowed: typeof row["solo_allowed"] === "boolean" ? row["solo_allowed"] : null,
    judging: isJudging(String(row["judging"] ?? "")) ? (row["judging"] as Judging) : null,
    submittedAt: String(row["submitted_at"] ?? ""),
    status: (row["status"] as Status) ?? "pending",
    decisionNote: text(row["decision_note"]),
  };
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

/**
 * Whether the reader may create a hackathon.
 *
 * Asked through the function in the schema rather than by selecting from the
 * grants table, so the page that hides the button and the action that would
 * have handled the press cannot answer it differently.
 */
export async function mayOrganize(db: SupabaseClient): Promise<boolean> {
  const { data, error } = await db.rpc("may_organize");

  return error === null && data === true;
}

/** Whether the reader reviews applications. */
export async function isStaff(db: SupabaseClient): Promise<boolean> {
  const { data, error } = await db.rpc("is_staff");

  return error === null && data === true;
}

/**
 * The reader's own most recent application, so the page can say where it stands
 * instead of offering the form again to somebody already in the queue.
 */
export async function ownApplication(
  db: SupabaseClient,
  userId: string,
): Promise<Application | null> {
  const read = (columns: string) =>
    db
      .from("organizer_applications")
      .select(columns)
      .eq("applicant", userId)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle();

  let { data, error } = await read(DRESSED);

  if (error !== null) {
    ({ data } = await read(COLUMNS));
  }

  return data === null ? null : shape(data as unknown as Record<string, unknown>);
}

/**
 * The queue, oldest first.
 *
 * Oldest rather than newest, because this is a list somebody works through and
 * the one that has been waiting longest is the one that should be answered
 * next. A newest-first queue quietly starves its own bottom.
 */
export async function applicationQueue(db: SupabaseClient): Promise<Application[]> {
  const read = (columns: string) =>
    db
      .from("organizer_applications")
      .select(columns)
      .order("status", { ascending: true })
      .order("submitted_at", { ascending: true });

  let { data, error } = await read(DRESSED);

  if (error !== null) {
    ({ data } = await read(COLUMNS));
  }

  return (data ?? []).map((row) => shape(row as unknown as Record<string, unknown>));
}

/** What somebody types into the form. Every field a string, because a form is strings. */
export interface Draft {
  organization: string;
  contactEmail: string;
  link: string;
  eventName: string;
  prizeEstimate: string;
  format: string;
  city: string;
  xHandle: string;
  /** Wall clock in `timeZone`, the way a datetime box writes it. */
  startsAt: string;
  endsAt: string;
  timeZone: string;
  teamSize: string;
  /** "yes" when the box is ticked, empty when it is not. */
  soloAllowed: string;
  judging: string;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** An X username from "@ada", "ada" or a link to the profile, or null. */
export function handleOf(typed: string): string | null {
  const bare = typed
    .trim()
    .replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/.*$/, "");

  return /^[A-Za-z0-9_]{1,15}$/.test(bare) ? bare : null;
}

/** "12 March 2027 10:00 – 14 March 2027 18:00 (GMT+3)", as the queue and the mail show it. */
export function windowOf(startsAt: string, endsAt: string, zone: string): string {
  /* Read and printed as UTC, so the clock somebody typed is the clock shown. */
  const said = (local: string) => {
    const day = new Date(`${local}:00Z`).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });

    return `${day} ${local.slice(11)}`;
  };

  return `${said(startsAt)} – ${said(endsAt)} (${offsetOf(zone, momentIn(startsAt, zone))})`;
}

/**
 * What an approved application already answered, handed to the creation form.
 *
 * The window is stored as the sentence `windowOf` wrote, whose offset is the
 * only record of which clock the hours were on, so the two moments are read
 * back out of it. An older application with free text there keeps its name and
 * place and lets the form suggest its own dates.
 */
export function suggestionFrom(application: Application): Suggestion {
  const said = application.eventWindow.match(
    /(\d{2}:\d{2}) – .* (\d{2}:\d{2}) \((?:GMT|UTC)(?:([+-])(\d{1,2})(?::(\d{2}))?)?\)$/,
  );

  const at = (day: string | null, clock: string | undefined): number | null => {
    if (said === null || day === null || clock === undefined) {
      return null;
    }

    const ahead = (Number(said[4] ?? 0) * 60 + Number(said[5] ?? 0)) * (said[3] === "-" ? -60 : 60);

    return Date.parse(`${day}T${clock}:00Z`) / 1000 - ahead;
  };

  return {
    name: application.eventName,
    location: application.format === "online" ? "Virtual" : (application.city ?? ""),
    startsAt: at(application.startsOn, said?.[1]),
    endsAt: at(application.endsOn, said?.[2]),
  };
}

export interface Suggestion {
  name: string;
  location: string;
  /** Seconds since the epoch, or null when the application did not say. */
  startsAt: number | null;
  endsAt: number | null;
}

export function isZone(zone: string): boolean {
  try {
    return zone.length > 0 && new Intl.DateTimeFormat("en-GB", { timeZone: zone }) !== null;
  } catch {
    return false;
  }
}

const LINK = /^https?:\/\/.{3,200}$/;

/**
 * The first thing wrong with a draft, said the way the person would say it.
 *
 * The same rules are constraints in the schema. Those are what actually hold
 * the line; this exists so a mistyped email comes back as a sentence rather
 * than as the name of a Postgres constraint.
 */
export function whatIsWrong(draft: Draft): string | null {
  if (draft.organization.length === 0 || draft.organization.length > 120) {
    return "Tell us who is running it, in at most a hundred and twenty characters.";
  }

  if (!EMAIL.test(draft.contactEmail)) {
    return "That email address does not look like one we could write back to.";
  }

  if (draft.link.length > 0 && !LINK.test(draft.link)) {
    return "The website is the full https:// address.";
  }

  if (draft.xHandle.length > 0 && handleOf(draft.xHandle) === null) {
    return "That does not look like an X username.";
  }

  if (draft.eventName.length === 0 || draft.eventName.length > 120) {
    return "The event needs a name, even a working one.";
  }

  if (!isFormat(draft.format)) {
    return "Choose whether it is online, in person or hybrid.";
  }

  if (draft.format !== "online" && (draft.city.length === 0 || draft.city.length > 80)) {
    return "Say which city it will be held in.";
  }

  if (
    !MOMENT.test(draft.startsAt) ||
    !MOMENT.test(draft.endsAt) ||
    Number.isNaN(Date.parse(`${draft.startsAt}:00Z`)) ||
    Number.isNaN(Date.parse(`${draft.endsAt}:00Z`))
  ) {
    return "Pick the day and time it starts and ends.";
  }

  if (!isZone(draft.timeZone)) {
    return "Choose the time zone.";
  }

  if (draft.endsAt <= draft.startsAt) {
    return "The end comes after the start.";
  }

  const prize = Number(draft.prizeEstimate);

  if (!Number.isFinite(prize) || prize < 0 || prize > 100000000) {
    return "The prize estimate is a number of US dollars.";
  }

  if (!(TEAM_SIZES as readonly number[]).includes(Number(draft.teamSize))) {
    return "Choose the largest team size.";
  }

  if (!isJudging(draft.judging)) {
    return "Choose how winners are picked.";
  }

  return null;
}

/** The columns as the schema spells them, from a draft that has already passed the check. */
export function columnsFrom(draft: Draft, applicant: string) {
  return {
    applicant,
    organization: draft.organization,
    contact_email: draft.contactEmail,
    link: draft.link.length === 0 ? null : draft.link,
    event_name: draft.eventName,
    event_window: windowOf(draft.startsAt, draft.endsAt, draft.timeZone),
    prize_estimate: Number(draft.prizeEstimate),
    format: draft.format,
    city: draft.format === "online" || draft.city.length === 0 ? null : draft.city,
    x_handle: draft.xHandle.length === 0 ? null : handleOf(draft.xHandle),
    starts_on: draft.startsAt.slice(0, 10),
    ends_on: draft.endsAt.slice(0, 10),
    team_size: Number(draft.teamSize),
    solo_allowed: draft.soloAllowed === "yes",
    judging: draft.judging,
  };
}
