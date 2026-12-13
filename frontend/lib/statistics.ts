import { PRIZE_ASSETS, codeOf, dollarsOf } from "./money";

/** Public analytics count approved wallet registrations, never pending applications. */
export interface AnalyticsRows {
  hackathons: { contract_id: string; name: string; slug: string; logo_url?: string | null; banner_url?: string | null }[];
  /** `organizer` is the address the contract recorded, the same key the management panel lists by. */
  states: { contract_id: string; phase: number; prize_asset: string | null; organizer?: string | null }[];
  participants: { contract_id: string; address: string; approved_at_ledger: number }[];
  profiles: { id: string; country: string | null; created_at: string }[];
  links: { address: string; profile_id: string }[];
  approvals: { contract_id: string; ledger: number; occurred_at: string }[];
  submissions: { contract_id: string; team_id: number; status: number }[];
  /** Amounts arrive as decimal strings; `numeric(39, 0)` does not fit a number. */
  payments: { contract_id: string; track: string; amount: string; kind: number }[];
  /** Every ledger a hackathon's contract published in, one row per event. */
  ledgers: { contract_id: string; ledger: number }[];
}

export type AnalyticsScope = "current" | "all" | "past" | `organizer:${string}` | string;

/**
 * The events one address runs, as a scope. Keyed by the address on chain rather
 * than by a profile for the reason `organized.ts` gives: the contract names a
 * key as the organizer and has never heard of an account.
 */
export const ORGANIZER_SCOPE = "organizer:";
export const organizerScope = (address: string) => `${ORGANIZER_SCOPE}${address}`;
/**
 * `lumen` is the dollar price of one XLM, or null when no quote could be had.
 * Passed in rather than fetched so this stays a pure function of its rows: the
 * one figure here that comes from off chain arrives as an argument, and a test
 * can pin it.
 */
export function summarize(rows: AnalyticsRows, scope: AnalyticsScope, now = new Date(), lumen: number | null = null) {
  const phases = new Map(rows.states.map((row) => [row.contract_id, row.phase]));
  const organizers = new Map(rows.states.map((row) => [row.contract_id, row.organizer ?? null]));
  const events = rows.hackathons.map((row) => ({
    ...row, phase: phases.get(row.contract_id) ?? null, organizer: organizers.get(row.contract_id) ?? null,
  }));
  const organizer = scope.startsWith(ORGANIZER_SCOPE) ? scope.slice(ORGANIZER_SCOPE.length) : null;
  const selected = events.filter((row) => scope === "all" || (organizer !== null ? row.organizer === organizer : scope === "current"
    ? row.phase !== null && row.phase >= 1 && row.phase < 8
    : scope === "past" ? row.phase === 8 || row.phase === 9 : row.contract_id === scope));
  const ids = new Set(selected.map((row) => row.contract_id));
  const participants = rows.participants.filter((row) => ids.has(row.contract_id));
  const profiles = new Map(rows.profiles.map((row) => [row.id, row]));
  const owners = new Map(rows.links.map((row) => [row.address, row.profile_id]));
  const times = new Map(rows.approvals.map((row) => [`${row.contract_id}:${row.ledger}`, row.occurred_at]));
  const countries = new Map<string, number>();
  const days = new Map<string, number>();
  let missingCountry = 0;
  let missingDate = 0;
  for (const row of participants) {
    const country = profiles.get(owners.get(row.address) ?? "")?.country;
    if (country) countries.set(country, (countries.get(country) ?? 0) + 1);
    else missingCountry++;
    const timestamp = times.get(`${row.contract_id}:${row.approved_at_ledger}`);
    if (timestamp && Number.isFinite(Date.parse(timestamp))) {
      const day = new Date(timestamp).toISOString().slice(0, 10);
      days.set(day, (days.get(day) ?? 0) + 1);
    } else missingDate++;
  }
  let cumulative = 0;
  const timeline = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => {
    cumulative += count;
    return { date, count, total: cumulative };
  });
  const submissions = rows.submissions.filter((row) => ids.has(row.contract_id));
  // Only kind 0. The other two are a sweep and a returned no-award, which left
  // the vault without anybody winning them; counting those as prize money would
  // credit an event for a prize nobody was paid.
  // Totalled per token, never across them: a hackathon paying in XLM and one
  // paying in USDC have nothing addable between them without a quote.
  const byAsset = new Map<string, { amount: bigint; payouts: number }>();
  const paidByEvent = new Map<string, Map<string, bigint>>();
  const assets = new Map(rows.states.map((row) => [row.contract_id, row.prize_asset]));
  for (const row of rows.payments) {
    if (!ids.has(row.contract_id) || row.kind !== 0) continue;
    const code = codeOf(assets.get(row.contract_id) ?? null);
    const running = byAsset.get(code) ?? { amount: BigInt(0), payouts: 0 };
    byAsset.set(code, { amount: running.amount + BigInt(row.amount), payouts: running.payouts + 1 });
    const event = paidByEvent.get(row.contract_id) ?? new Map<string, bigint>();
    event.set(code, (event.get(code) ?? BigInt(0)) + BigInt(row.amount));
    paidByEvent.set(row.contract_id, event);
  }
  // The two tokens the product offers first and in their own order; anything
  // else follows alphabetically.
  const rank = (code: string) => {
    const known = PRIZE_ASSETS.findIndex((asset) => asset.code === code);
    return known === -1 ? PRIZE_ASSETS.length : known;
  };
  // Kept as a string across the boundary: a BigInt cannot be serialised to the
  // client, and a number loses stroops long before it loses the total.
  const paidAssets = [...byAsset]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([code, { amount, payouts }]) => ({
      code, amount: amount.toString(), payouts, dollars: dollarsOf(code, amount, lumen),
    }));
  // One dollar figure only when every token in it could be valued. A total
  // that silently left the XLM out would be a smaller number presented as all
  // of it.
  const paidDollars = paidAssets.every((asset) => asset.dollars !== null)
    ? paidAssets.reduce((sum, asset) => sum + (asset.dollars ?? 0), 0)
    : null;
  // A transaction is not recorded directly, so the ledgers a contract
  // published in stand for them: each is at least one transaction, which
  // makes this a floor rather than an estimate.
  const transactions = new Set(
    rows.ledgers.filter((row) => ids.has(row.contract_id)).map((row) => `${row.contract_id}:${row.ledger}`),
  ).size;
  const hackersByEvent = new Map<string, Set<string>>();
  for (const row of participants) {
    const set = hackersByEvent.get(row.contract_id) ?? new Set<string>();
    set.add(row.address);
    hackersByEvent.set(row.contract_id, set);
  }
  const projectsByEvent = new Map<string, number>();
  for (const row of submissions) projectsByEvent.set(row.contract_id, (projectsByEvent.get(row.contract_id) ?? 0) + 1);
  const breakdown = selected
    .map((event) => ({
      contractId: event.contract_id,
      name: event.name,
      slug: event.slug,
      logoUrl: event.logo_url ?? null,
      bannerUrl: event.banner_url ?? null,
      finished: event.phase === 8 || event.phase === 9,
      hackers: hackersByEvent.get(event.contract_id)?.size ?? 0,
      projects: projectsByEvent.get(event.contract_id) ?? 0,
      paid: [...(paidByEvent.get(event.contract_id) ?? new Map<string, bigint>())]
        .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
        .map(([code, amount]) => ({ code, amount: amount.toString() })),
    }))
    .sort((a, b) => b.hackers - a.hackers || a.name.localeCompare(b.name));
  const cutoff = now.getTime() - 30 * 86_400_000;
  return {
    scope, events, selected: selected.length,
    label: organizer !== null ? "My hackathons" : scope === "all" ? "All hackathons" : scope === "current" ? "Current hackathons" : scope === "past" ? "Past hackathons" : selected[0]?.name ?? "Unknown hackathon",
    updatedAt: now.toISOString(),
    totalUsers: profiles.size,
    newUsers: rows.profiles.filter((row) => Date.parse(row.created_at) >= cutoff && Date.parse(row.created_at) <= now.getTime()).length,
    registrations: participants.length,
    hackers: new Set(participants.map((row) => row.address)).size,
    countryCount: countries.size,
    countries: [...countries].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count || a.code.localeCompare(b.code)),
    missingCountry, missingDate, timeline,
    projects: submissions.length,
    paidAssets, paidDollars, transactions, breakdown,
  };
}
export type Statistics = ReturnType<typeof summarize>;

/** Supabase caps responses; keep reading ordered pages instead of silently undercounting. */
export async function readPages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await read(offset, offset + size - 1);
    if (error) throw new Error(error.message);
    if (data === null) throw new Error("Statistics returned no data");
    rows.push(...data);
    if (data.length < size) return rows;
  }
}

/**
 * Which date labels fit under the timeline without touching.
 *
 * The points sit where their dates fall, not evenly, so two dates days apart
 * on a months long axis land on top of each other ("Nov 28" over "Dec 2").
 * The last date is always kept, because it is the one somebody reads; then the
 * first, then the middle, each only if it clears every label already kept.
 */
export function spacedLabels(xs: readonly number[], minGap: number): number[] {
  if (xs.length === 0) {
    return [];
  }

  const last = xs.length - 1;
  const kept: number[] = [last];

  for (const candidate of [0, Math.floor(last / 2)]) {
    if (!kept.includes(candidate) && kept.every((one) => Math.abs(xs[one]! - xs[candidate]!) >= minGap)) {
      kept.push(candidate);
    }
  }

  return kept.sort((a, b) => a - b);
}
