import { db } from "./chain";
import { cachedRulesFor } from "./cached-chain";

/**
 * What a person has done, read through the wallets they proved are theirs.
 *
 * The chain knows addresses and this product knows people, and `wallet_links`
 * is the one join between them. Going through it rather than through whatever
 * wallet this browser has connected means the record belongs to the profile:
 * it shows on anybody's profile, not only your own, and it does not change
 * when somebody switches wallets in an extension.
 *
 * A placing is read from `results`, which holds the whole ranking the contract
 * computed, not only the paid places. Coming 400th is a result too, and the
 * person who came 400th is entitled to read it.
 */

export interface Entered {
  contractId: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  /** Registration opening and submissions closing, seconds since the epoch. */
  startsAt: number | null;
  endsAt: number | null;
  approvedAtLedger: number;
}

export interface Placing {
  contractId: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  track: string;
  rank: number;
  /** How many projects the contract ranked on this track. */
  of: number;
  /** What the contract paid for this place, in stroops, or null when nothing moved. */
  paid: bigint | null;
  /** The token it was paid in, from the frozen rules. */
  asset: string | null;
}

export interface ProfileRecord {
  entered: Entered[];
  /** The hackathons one of their wallets organizes, by the contract's own record. */
  created: Entered[];
  placings: Placing[];
}

const NOTHING: ProfileRecord = { entered: [], created: [], placings: [] };

export async function recordOf(profileId: string): Promise<ProfileRecord> {
  if (db === null) {
    return NOTHING;
  }

  const { data: links } = await db
    .from("wallet_links")
    .select("address")
    .eq("profile_id", profileId);

  const addresses = (links ?? []).map((row) => String(row.address));

  if (addresses.length === 0) {
    return NOTHING;
  }

  const [{ data: joined }, { data: teams }, { data: organized }] = await Promise.all([
    db
      .from("participants")
      .select("contract_id, approved_at_ledger")
      .in("address", addresses)
      .order("approved_at_ledger", { ascending: false }),
    db.from("team_members").select("contract_id, team_id").in("address", addresses),
    /* The organizer as the contract records it, read by the indexer, rather
       than whoever filled in the name beside it. */
    db.from("hackathon_state").select("contract_id").in("organizer", addresses),
  ]);

  /* One entry per hackathon even when two of their wallets were both let in. */
  const seen = new Set<string>();
  const rows = (joined ?? []).filter((row) => {
    const id = String(row.contract_id);

    if (seen.has(id)) {
      return false;
    }

    seen.add(id);

    return true;
  });

  const createdIds = [...new Set((organized ?? []).map((row) => String(row.contract_id)))];

  if (rows.length === 0 && createdIds.length === 0) {
    return NOTHING;
  }

  const ids = [...new Set([...rows.map((row) => String(row.contract_id)), ...createdIds])];
  const teamIds = [...new Set((teams ?? []).map((row) => Number(row.team_id)))];

  const [written, state, results, payments] = await Promise.all([
    db
      .from("hackathons")
      .select("contract_id, slug, name, logo_url, banner_url")
      .in("contract_id", ids)
      /* The banner arrived in a later migration. Without it the cards still
         have a name and a logo, which is better than having nothing. */
      .then((answer) =>
        answer.error === null
          ? answer
          : db!.from("hackathons").select("contract_id, slug, name, logo_url").in("contract_id", ids),
      ),
    db.from("hackathon_state").select("contract_id, phase, prize_asset").in("contract_id", ids),
    teamIds.length === 0
      ? Promise.resolve({ data: [] as Record<string, unknown>[] })
      : db.from("results").select("contract_id, track, rank, team_id").in("contract_id", ids),
    db
      .from("payments")
      .select("contract_id, track, rank, amount")
      .in("recipient", addresses)
      .eq("kind", 0),
  ]);

  const named = new Map(
    ((written.data ?? []) as Record<string, unknown>[]).map((row) => [String(row["contract_id"]), row]),
  );
  const phases = new Map((state.data ?? []).map((row) => [String(row.contract_id), row]));

  /* The dates live in the frozen rules rather than in our tables. Read through
     the cache, which keeps a locked constitution forever. */
  const rules = await Promise.all(
    ids.map((id) => {
      const phase = phases.get(id)?.phase;

      return cachedRulesFor(id, typeof phase === "number" ? phase : null).catch(() => null);
    }),
  );

  const cardOf = (id: string, approvedAtLedger: number): Entered[] => {
    const hackathon = named.get(id);

    /* The indexer can see a contract before anybody has named it. A card
       reading "untitled" tells nobody anything. */
    if (hackathon === undefined) {
      return [];
    }

    const schedule = rules[ids.indexOf(id)]?.schedule;

    return [
      {
        contractId: id,
        slug: String(hackathon["slug"]),
        name: String(hackathon["name"]),
        logoUrl: text(hackathon["logo_url"]),
        bannerUrl: text(hackathon["banner_url"]),
        startsAt: schedule?.registrationOpens ?? null,
        endsAt: schedule?.submissionCloses ?? null,
        approvedAtLedger,
      },
    ];
  };

  const entered = rows.flatMap((row) =>
    cardOf(String(row.contract_id), Number(row.approved_at_ledger)),
  );

  /* Newest first by when it opens, the order an organizer remembers them in. */
  const created = createdIds
    .flatMap((id) => cardOf(id, 0))
    .sort((a, b) => (b.startsAt ?? 0) - (a.startsAt ?? 0));

  /* Their team in each hackathon, so a placing is matched to the team they
     were on rather than to every team that shared a number elsewhere. */
  const theirs = new Set((teams ?? []).map((row) => `${row.contract_id}:${row.team_id}`));
  const placed = ((results.data ?? []) as Record<string, unknown>[]);

  const counts = new Map<string, number>();

  for (const row of placed) {
    const key = `${row["contract_id"]}:${row["track"]}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const paid = new Map<string, bigint>();

  for (const row of payments.data ?? []) {
    const key = `${row.contract_id}:${row.track}:${row.rank}`;
    paid.set(key, (paid.get(key) ?? BigInt(0)) + BigInt(String(row.amount)));
  }

  const placings = placed
    .filter((row) => theirs.has(`${row["contract_id"]}:${row["team_id"]}`))
    .flatMap((row): Placing[] => {
      const id = String(row["contract_id"]);
      const hackathon = named.get(id);

      if (hackathon === undefined) {
        return [];
      }

      const track = String(row["track"]);
      const rank = Number(row["rank"]);

      return [
        {
          contractId: id,
          slug: String(hackathon["slug"]),
          name: String(hackathon["name"]),
          logoUrl: text(hackathon["logo_url"]),
          track,
          rank,
          of: counts.get(`${id}:${track}`) ?? rank,
          paid: paid.get(`${id}:${track}:${rank}`) ?? null,
          asset: text(phases.get(id)?.prize_asset),
        },
      ];
    })
    /* Best first. A first place is what somebody opens a profile to see. */
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

  return { entered, created, placings };
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}
