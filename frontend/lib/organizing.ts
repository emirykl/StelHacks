import type { SupabaseClient } from "@supabase/supabase-js";

import { toSmallestUnit, totalPrize } from "./constitution";
import { readPlan, type Plan } from "./plan";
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
  /** The whole form as it was filled in. Null on applications from before it was. */
  plan: Plan | null;
  /** The hackathon it became. One approval creates one hackathon. */
  contractId: string | null;
}

/** Approved, filled in completely and not created yet: the one state that may create. */
export function isReady(application: Application | null): application is Application & { plan: Plan } {
  return (
    application !== null &&
    application.status === "approved" &&
    application.plan !== null &&
    application.contractId === null
  );
}

const COLUMNS =
  "id, applicant, organization, contact_email, link, event_name, event_window, prize_estimate, submitted_at, status, decision_note";

/* The same, with the format columns, which arrive in a later migration. Asked
   for first and dropped when the database is a migration behind, so the queue
   still reads rather than coming back empty. */
const DRESSED = `${COLUMNS}, format, city, x_handle, starts_on, ends_on, team_size, solo_allowed, judging`;

/* And with the full form, which came last. */
const COMPLETE = `${DRESSED}, plan, contract_id`;

/** The fullest answer the database can give, whichever migration it has reached. */
async function fullest<T>(
  ask: (columns: string) => PromiseLike<{ data: T | null; error: unknown }>,
): Promise<T | null> {
  for (const columns of [COMPLETE, DRESSED, COLUMNS]) {
    const { data, error } = await ask(columns);

    if (error === null) {
      return data;
    }
  }

  return null;
}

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
    plan: readPlan(row["plan"]),
    contractId: text(row["contract_id"]),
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
  const data = await fullest((columns) =>
    db
      .from("organizer_applications")
      .select(columns)
      .eq("applicant", userId)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );

  return data === null ? null : shape(data as unknown as Record<string, unknown>);
}

/** The approved application waiting to be created, newest first, or none. */
export async function readyApplication(
  db: SupabaseClient,
  userId: string,
): Promise<(Application & { plan: Plan }) | null> {
  const { data } = await db
    .from("organizer_applications")
    .select(COMPLETE)
    .eq("applicant", userId)
    .eq("status", "approved")
    .is("contract_id", null)
    .not("plan", "is", null)
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const found = data === null ? null : shape(data as unknown as Record<string, unknown>);

  return isReady(found) ? found : null;
}

/**
 * The queue, oldest first.
 *
 * Oldest rather than newest, because this is a list somebody works through and
 * the one that has been waiting longest is the one that should be answered
 * next. A newest-first queue quietly starves its own bottom.
 */
export async function applicationQueue(db: SupabaseClient): Promise<Application[]> {
  const data = await fullest((columns) =>
    db
      .from("organizer_applications")
      .select(columns)
      .order("status", { ascending: true })
      .order("submitted_at", { ascending: true }),
  );

  return (data ?? []).map((row) => shape(row as unknown as Record<string, unknown>));
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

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

const LINK = /^https?:\/\/[^\s.]+\.\S{2,200}$/i;

/** Who is asking: the one part of an application that is not the hackathon. */
export interface About {
  organization: string;
  contactEmail: string;
  link: string;
  xHandle: string;
}

/** A website as an address, whether or not somebody typed the front of it. */
export function linkOf(typed: string): string {
  const bare = typed.trim();

  return bare.length === 0 || /^https?:\/\//i.test(bare) ? bare : `https://${bare}`;
}

/**
 * What is wrong with who somebody says they are.
 *
 * The same rules are constraints in the schema. Those are what actually hold
 * the line; this exists so a mistyped email comes back as a sentence rather
 * than as the name of a Postgres constraint.
 */
export function gapsAbout(about: About): string[] {
  const organization = about.organization.trim();

  return [
    ...(organization.length === 0 || organization.length > 120 ? ["Your name or company"] : []),
    ...(EMAIL.test(about.contactEmail.trim()) ? [] : ["A valid contact email"]),
    ...(about.link.trim().length > 0 && !LINK.test(linkOf(about.link)) ? ["The website address is not valid"] : []),
    ...(about.xHandle.trim().length > 0 && handleOf(about.xHandle) === null ? ["The X username is not valid"] : []),
  ];
}

/** The columns as the schema spells them, from answers that already passed the check. */
export function columnsFrom(about: About, plan: Plan, applicant: string) {
  return {
    applicant,
    organization: about.organization.trim(),
    contact_email: about.contactEmail.trim(),
    link: about.link.trim().length === 0 ? null : linkOf(about.link),
    x_handle: about.xHandle.trim().length === 0 ? null : handleOf(about.xHandle),
    event_name: plan.name,
    event_window: windowOf(plan.dates.opens, plan.dates.judgingCloses, plan.zone),
    prize_estimate: Number(totalPrize(plan.tracks) / toSmallestUnit("1")),
    starts_on: plan.dates.opens.slice(0, 10),
    ends_on: plan.dates.judgingCloses.slice(0, 10),
    plan,
  };
}
