import { isAccountAddress } from "./address";
import { DESCRIPTION_LIMIT } from "./criteria";
import { WEIGHT_TOTAL_BPS, toSmallestUnit, type FieldRule, type SubmissionFields, type Track } from "./constitution";
import { disordered, type Dates } from "./hackathon-dates";
import { OFFERED_ASSETS } from "./money";
import { isZone } from "./time-zone";
import { symbolOf } from "./words";

/**
 * Everything the creation form asks, as it was typed.
 *
 * One document with three readers: the applicant who writes it, the reviewer
 * who decides on it, and the form that signs it onto the chain once approved.
 * What we approved is therefore what gets created, not a summary of it.
 */
export interface Plan {
  asset: string;
  tracks: Track[];
  judges: string[];
  dates: Dates;
  zone: string;
  /** An index into the form's extension allowances, not the values themselves. */
  allowance: number;
  requires: SubmissionFields;
  openRegistration: boolean;
  /** A `ProjectVisibility` discriminant: public, participants or restricted. */
  visibility: 0 | 1 | 2;
  sponsorship: Sponsorship;
  name: string;
  tagline: string;
  description: string;
  location: string;
  tags: string;
  logo: string;
  banner: string;
}

export type Sponsorship = "closed" | "money" | "categories";

export const REQUIRED_FIELDS: { field: keyof SubmissionFields; label: string }[] = [
  { field: "repository", label: "Repository" },
  { field: "demoVideo", label: "Demo video" },
  { field: "liveUrl", label: "Live site" },
  { field: "pitchDeck", label: "Pitch deck" },
  { field: "deployedContract", label: "Deployed contract" },
];

export const FIELD_RULES: { value: FieldRule; label: string }[] = [
  { value: "required", label: "Required" },
  { value: "optional", label: "Optional" },
  { value: "unasked", label: "Not needed" },
];

/**
 * The criteria somebody has started on.
 *
 * A track opens with three empty rows, and an organizer who wants two should
 * not be stopped over the one they never touched. All of them when none has
 * been touched, so the form still asks for a first one.
 */
export function writtenIn(track: Track): Track["criteria"] {
  const started = track.criteria.filter(
    (one) => one.id.trim() !== "" || one.weightBps > 0 || (one.description ?? "").trim() !== "",
  );

  return started.length === 0 ? track.criteria : started;
}

/** What a track still needs, in the words of its own boxes. */
export function missingFrom(track: Track): string[] {
  const criteria = writtenIn(track);
  const weight = criteria.reduce((sum, c) => sum + c.weightBps, 0);

  return [
    /* Names measured as the symbols they will become. A track or a criterion
       called "!!" is a phrase with nothing in it once the contract has it. */
    ...(symbolOf(track.id).length === 0 ? ["Track name"] : []),
    ...(track.prizes.some((prize) => toSmallestUnit(prize.amount) <= BigInt(0)) ? ["Every prize needs an amount, or remove it"] : []),
    ...(criteria.some((criterion) => symbolOf(criterion.id).length === 0) ? ["Criterion name"] : []),
    /* Every criterion explained. A symbol and a weight are enough to count a
       score and not enough to give one, and the AI review is handed nothing
       else to read. */
    ...(criteria.some((criterion) => (criterion.description ?? "").trim().length === 0)
      ? ["What judges should look for"]
      : []),
    /* The contract refuses a criterion worth nothing and two that share a name,
       and says only that the constitution is invalid. */
    ...(criteria.some((criterion) => criterion.weightBps === 0) ? ["Every criterion needs points"] : []),
    ...(new Set(criteria.map((criterion) => symbolOf(criterion.id))).size !== criteria.length
      ? ["Two criteria share a name"]
      : []),
    ...(weight === WEIGHT_TOTAL_BPS ? [] : ["Points have to add up to 100"]),
  ];
}

/** The judge addresses somebody typed, without the empty boxes. */
export function typedJudges(judges: readonly string[]): string[] {
  return judges.map((judge) => judge.trim()).filter((judge) => judge.length > 0);
}

/**
 * Everything still missing, and the step of the form it is on.
 *
 * Asked by the form while it is filled in and by the server when it is sent,
 * so an application that reaches a reviewer is one that can be created.
 *
 * `now` is null when the schedule may already have started.
 */
export function gapsIn(
  plan: Pick<Plan, "name" | "tracks" | "judges" | "dates" | "zone" | "asset">,
  now: number | null,
): { step: number; what: string }[] {
  const { name, tracks, dates, zone, asset } = plan;
  const judges = typedJudges(plan.judges);
  const outOfOrder = disordered(dates, now, zone);

  return [
    ...(name.trim().length === 0 ? [{ step: 0, what: "Hackathon name" }] : []),
    ...tracks.flatMap((track, index) =>
      missingFrom(track).map((what) => ({
        step: 1,
        what: tracks.length === 1 ? what : `Track ${index + 1}: ${what}`,
      })),
    ),
    /* Two names that reduce to one symbol are one track as far as the contract
       is concerned, and the prize table built from them would carry the same
       position twice. */
    ...(new Set(tracks.map((track) => symbolOf(track.id))).size !== tracks.length
      ? [{ step: 1, what: "Two tracks share a name" }]
      : []),
    ...(asset.length !== 56 ? [{ step: 1, what: "The prize currency could not be read" }] : []),
    ...(outOfOrder !== null ? [{ step: 2, what: outOfOrder }] : []),
    /* A mistyped address is said rather than dropped, or the hackathon would
       be created without that judge. */
    ...(judges.length === 0
      ? [{ step: 2, what: "At least one judge" }]
      : judges.every(isAccountAddress)
        ? []
        : [{ step: 2, what: "A judge address is not valid" }]),
  ];
}

/**
 * A plan out of something untrusted, or null when it is not one.
 *
 * It comes back from a browser and is shown to a reviewer, so every field is
 * checked and bounded here rather than wherever it happens to be drawn.
 */
export function readPlan(raw: unknown): Plan | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }

  const was = raw as Record<string, unknown>;
  const dates = record(was["dates"]);
  const requires = record(was["requires"]);
  const tracks = list(was["tracks"], 20).map(readTrack);
  const zone = words(was["zone"], 64);
  const asset = words(was["asset"], 56);

  if (
    tracks.length === 0 ||
    tracks.some((track) => track === null) ||
    !isZone(zone) ||
    !OFFERED_ASSETS.some((offered) => offered.contract === asset)
  ) {
    return null;
  }

  const visibility = was["visibility"];
  const sponsorship = was["sponsorship"];

  return {
    asset,
    zone,
    tracks: tracks as Track[],
    judges: list(was["judges"], 50).map((judge) => words(judge, 56)),
    dates: {
      opens: moment(dates["opens"]),
      registrationCloses: moment(dates["registrationCloses"]),
      submissionCloses: moment(dates["submissionCloses"]),
      judgingCloses: moment(dates["judgingCloses"]),
    },
    allowance: whole(was["allowance"], 3),
    requires: Object.fromEntries(
      REQUIRED_FIELDS.map(({ field }) => [
        field,
        FIELD_RULES.find((rule) => rule.value === requires[field])?.value ?? "optional",
      ]),
    ) as unknown as SubmissionFields,
    openRegistration: was["openRegistration"] === true,
    /* Unknown values fail closed rather than opening a gallery. */
    visibility: visibility === 0 || visibility === 1 ? visibility : 2,
    sponsorship: sponsorship === "closed" || sponsorship === "categories" ? sponsorship : "money",
    name: words(was["name"], 120),
    tagline: words(was["tagline"], 300),
    description: words(was["description"], 10_000),
    location: words(was["location"], 120),
    tags: words(was["tags"], 400),
    logo: picture(was["logo"]),
    banner: picture(was["banner"]),
  };
}

function readTrack(raw: unknown): Track | null {
  const was = record(raw);
  const criteria = list(was["criteria"], 20).map(record);
  const prizes = list(was["prizes"], 50).map(record);

  if (criteria.length === 0 || prizes.length === 0) {
    return null;
  }

  return {
    id: words(was["id"], 40),
    noAwardAllowed: was["noAwardAllowed"] === true,
    criteria: criteria.map((one) => ({
      id: words(one["id"], 40),
      weightBps: whole(one["weightBps"], WEIGHT_TOTAL_BPS),
      description: words(one["description"], DESCRIPTION_LIMIT),
    })),
    prizes: prizes.map((one, index) => {
      const amount = words(one["amount"], 20);

      return { rank: index + 1, amount: /^\d+(\.\d+)?$/.test(amount) ? amount : "" };
    }),
  };
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function list(value: unknown, most: number): unknown[] {
  return Array.isArray(value) ? value.slice(0, most) : [];
}

function words(value: unknown, most: number): string {
  return typeof value === "string" ? value.trim().slice(0, most) : "";
}

function whole(value: unknown, most: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= most ? value : 0;
}

/** Empty when it is not a real day and time, which `disordered` then reports. */
function moment(value: unknown): string {
  return typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}:00Z`))
    ? value
    : "";
}

function picture(value: unknown): string {
  return typeof value === "string" && /^https:\/\/\S{3,500}$/.test(value) ? value : "";
}
