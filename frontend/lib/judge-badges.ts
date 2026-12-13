import { db } from "./chain";

/**
 * The hackathons a person was named to judge, for the badges on their profile.
 *
 * Read the way the rest of the profile's record is: through the wallets they
 * proved are theirs, against `hackathon_state.judges`, which the indexer copies
 * from the locked constitution. Nobody can award themselves one; the organizer
 * named the address before anybody entered, and the profile only shows it.
 */

export interface JudgeBadge {
  contractId: string;
  slug: string;
  name: string;
  /** "Nova Hack Judge", as the badge reads. */
  label: string;
  /** The hackathon's logo, which tells apart two events with the same name. */
  logoUrl: string | null;
}

/**
 * One badge per hackathon, named after it, in the order the hackathons are
 * listed. A hackathon with no written name has nothing to put on a badge and
 * is left out rather than shown as an address.
 */
export function badgesFrom(
  judged: readonly string[],
  written: readonly {
    contract_id: string;
    slug: string | null;
    name: string | null;
    logo_url?: string | null;
  }[],
): JudgeBadge[] {
  const wanted = new Set(judged);
  const seen = new Set<string>();
  const badges: JudgeBadge[] = [];

  for (const row of written) {
    if (!wanted.has(row.contract_id) || seen.has(row.contract_id)) {
      continue;
    }

    const name = (row.name ?? "").trim();

    if (name.length === 0 || row.slug === null) {
      continue;
    }

    seen.add(row.contract_id);
    badges.push({
      contractId: row.contract_id,
      slug: row.slug,
      name,
      label: `${name} Judge`,
      logoUrl: row.logo_url ?? null,
    });
  }

  return badges;
}

export async function judgeBadgesOf(profileId: string): Promise<JudgeBadge[]> {
  if (db === null) {
    return [];
  }

  const { data: links } = await db.from("wallet_links").select("address").eq("profile_id", profileId);
  const addresses = (links ?? []).map((row) => String(row.address));

  if (addresses.length === 0) {
    return [];
  }

  const { data: judged } = await db
    .from("hackathon_state")
    .select("contract_id")
    .overlaps("judges", addresses);

  const ids = [...new Set((judged ?? []).map((row) => String(row.contract_id)))];

  if (ids.length === 0) {
    return [];
  }

  const { data: written } = await db
    .from("hackathons")
    .select("contract_id, slug, name, logo_url")
    .in("contract_id", ids)
    .order("created_at", { ascending: false });

  return badgesFrom(
    ids,
    (written ?? []).map((row) => ({
      contract_id: String(row.contract_id),
      slug: row.slug === null ? null : String(row.slug),
      name: row.name === null ? null : String(row.name),
      logo_url: row.logo_url === null ? null : String(row.logo_url),
    })),
  );
}
