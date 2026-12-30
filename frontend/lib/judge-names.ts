import { read } from "./service-db";

/** What each judge calls themselves, for the wallets somebody here has linked. */
export async function namesOf(addresses: string[]): Promise<Map<string, string>> {
  if (addresses.length === 0) {
    return new Map();
  }

  const links = await read(`wallet_links?address=in.(${addresses.join(",")})&select=address,profile_id`);
  const ids = [...new Set(links.map((row) => String(row["profile_id"])))];

  if (ids.length === 0) {
    return new Map();
  }

  const people = await read(`profiles?id=in.(${ids.join(",")})&select=id,display_name,username`);
  const names = new Map(people.map((row) => [String(row["id"]), String(row["display_name"] || row["username"] || "")]));

  return new Map(
    links
      .map((row) => [String(row["address"]), names.get(String(row["profile_id"])) ?? ""] as const)
      .filter(([, name]) => name.length > 0),
  );
}
