import type { SupabaseClient } from "@supabase/supabase-js";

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

export const TIERS: { id: Tier; name: string; note: string }[] = [
  {
    id: "community",
    name: "Community",
    note: "No cut through five thousand dollars in prizes; five percent above it.",
  },
  {
    id: "standard",
    name: "Standard",
    note: "Five percent, paid on top of the prize table rather than out of it.",
  },
  {
    id: "annual",
    name: "Annual",
    note: "Flat yearly plan; the five-thousand-dollar prize threshold still applies.",
  },
];

export function isTier(value: string): value is Tier {
  return TIERS.some((tier) => tier.id === value);
}

/**
 * Each tier's starting rate, in basis points of the prize table.
 *
 * The rate is looked up here and written into the constitution at creation, and
 * from the lock onwards the contract reads it from the frozen document rather
 * than from this file. That is the whole arrangement: changing a number here
 * changes what the next event is quoted and cannot touch an event that already
 * locked, us included.
 *
 * Community and annual begin at zero. The creation form applies the common
 * five-thousand-dollar threshold after this lookup, so neither base waiver can
 * accidentally make a larger event free.
 */
export const FEE_BPS: Record<Tier, number> = {
  community: 0,
  standard: 500,
  annual: 0,
};

/** Five thousand dollars, expressed in the same seven-decimal units as form amounts. */
export const FEE_THRESHOLD_DOLLAR_UNITS = BigInt(5_000) * BigInt(10_000_000);

/** The minimum platform rate for an event whose announced prizes exceed the free limit. */
export const ABOVE_THRESHOLD_FEE_BPS = 500;

/**
 * Apply the prize-size rule on top of the organizer's granted rate.
 *
 * A community grant must not turn a larger event into a free event simply
 * because the estimate supplied during approval was smaller. The amount typed
 * into the creation form is the final source for that boundary. Existing paid
 * plans may already carry a higher rate, so the threshold is a floor rather
 * than a replacement.
 */
export function feeBpsForPrize(grantedBps: number, prizeDollars: bigint): number {
  return prizeDollars > FEE_THRESHOLD_DOLLAR_UNITS
    ? Math.max(grantedBps, ABOVE_THRESHOLD_FEE_BPS)
    : grantedBps;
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
  participantsEstimate: number;
  /** How it will be held. Null on applications from before it was asked. */
  format: Format | null;
  city: string | null;
  xHandle: string | null;
  startsOn: string | null;
  endsOn: string | null;
  teamSize: number | null;
  soloAllowed: boolean | null;
  judging: Judging | null;
  judgesReady: boolean | null;
  submittedAt: string;
  status: Status;
  decisionNote: string | null;
}

const COLUMNS =
  "id, applicant, organization, contact_email, link, event_name, event_window, prize_estimate, participants_estimate, submitted_at, status, decision_note";

/* The same, with the format columns, which arrive in a later migration. Asked
   for first and dropped when the database is a migration behind, so the queue
   still reads rather than coming back empty. */
const DRESSED = `${COLUMNS}, format, city, x_handle, starts_on, ends_on, team_size, solo_allowed, judging, judges_ready`;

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
    participantsEstimate: Number(row["participants_estimate"] ?? 0),
    format: isFormat(String(row["format"] ?? "")) ? (row["format"] as Format) : null,
    city: text(row["city"]),
    xHandle: text(row["x_handle"]),
    startsOn: text(row["starts_on"]),
    endsOn: text(row["ends_on"]),
    teamSize: typeof row["team_size"] === "number" ? row["team_size"] : null,
    soloAllowed: typeof row["solo_allowed"] === "boolean" ? row["solo_allowed"] : null,
    judging: isJudging(String(row["judging"] ?? "")) ? (row["judging"] as Judging) : null,
    judgesReady: typeof row["judges_ready"] === "boolean" ? row["judges_ready"] : null,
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
  participantsEstimate: string;
  format: string;
  city: string;
  xHandle: string;
  startsOn: string;
  endsOn: string;
  teamSize: string;
  /** "yes" when the box is ticked, empty when it is not. */
  soloAllowed: string;
  judging: string;
  judgesReady: string;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** An X username from "@ada", "ada" or a link to the profile, or null. */
export function handleOf(typed: string): string | null {
  const bare = typed
    .trim()
    .replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/.*$/, "");

  return /^[A-Za-z0-9_]{1,15}$/.test(bare) ? bare : null;
}

/** "12 – 14 March 2027", the way the dates read in the queue and the mail. */
export function windowOf(startsOn: string, endsOn: string): string {
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const long = (iso: string) =>
    day(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  if (startsOn === endsOn) {
    return long(startsOn);
  }

  const sameMonth = startsOn.slice(0, 7) === endsOn.slice(0, 7);
  const sameYear = startsOn.slice(0, 4) === endsOn.slice(0, 4);
  const first = sameMonth
    ? String(day(startsOn).getUTCDate())
    : sameYear
      ? day(startsOn).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })
      : long(startsOn);

  return `${first} – ${long(endsOn)}`;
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

  if (!DAY.test(draft.startsOn) || !DAY.test(draft.endsOn)) {
    return "Pick the start and end dates.";
  }

  if (draft.endsOn < draft.startsOn) {
    return "The end date comes after the start date.";
  }

  const prize = Number(draft.prizeEstimate);

  if (!Number.isFinite(prize) || prize < 0 || prize > 100000000) {
    return "The prize estimate is a number of US dollars.";
  }

  const people = Number(draft.participantsEstimate);

  if (!Number.isInteger(people) || people <= 0 || people > 1000000) {
    return "The number of hackers is a whole number above zero.";
  }

  if (!(TEAM_SIZES as readonly number[]).includes(Number(draft.teamSize))) {
    return "Choose the largest team size.";
  }

  if (!isJudging(draft.judging)) {
    return "Choose how winners are picked.";
  }

  if (draft.judging !== "community" && draft.judgesReady !== "yes" && draft.judgesReady !== "no") {
    return "Tell us whether your judges are ready.";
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
    event_window: windowOf(draft.startsOn, draft.endsOn),
    prize_estimate: Number(draft.prizeEstimate),
    participants_estimate: Number(draft.participantsEstimate),
    format: draft.format,
    city: draft.format === "online" || draft.city.length === 0 ? null : draft.city,
    x_handle: draft.xHandle.length === 0 ? null : handleOf(draft.xHandle),
    starts_on: draft.startsOn,
    ends_on: draft.endsOn,
    team_size: Number(draft.teamSize),
    solo_allowed: draft.soloAllowed === "yes",
    judging: draft.judging,
    judges_ready: draft.judging === "community" ? null : draft.judgesReady === "yes",
  };
}
