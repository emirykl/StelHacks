/**
 * What an organizer wrote about each criterion, and the digest that freezes it.
 *
 * The contract stores a criterion as a symbol and a weight, which is enough to
 * count a score and not enough to give one: "innovation" means something
 * different at every event. So each criterion carries a description, written
 * at creation, and that text is what a judge reads beside the score box and
 * what the AI review is asked to score against.
 *
 * The words live off chain, but their digest is the constitution's
 * `metadata_hash`, frozen at the lock with everything else. An organizer who
 * rewords "Innovation" after seeing who is ahead produces text that no longer
 * hashes to what the chain holds, and anybody can check it.
 */

/** Track symbol, then criterion symbol, then what it means. */
export type CriterionWords = Record<string, Record<string, string>>;

/** Long enough for a paragraph of guidance, short enough to sit beside a score box. */
export const DESCRIPTION_LIMIT = 600;

/**
 * The one serialization that is hashed.
 *
 * Keys sorted at both levels and text trimmed, so the same descriptions always
 * produce the same digest whatever order a form happened to build them in, and
 * an empty description is left out rather than hashed as an empty string.
 */
export function canonicalCriteria(words: CriterionWords): string {
  const sorted: CriterionWords = {};

  for (const track of Object.keys(words).sort()) {
    const inner: Record<string, string> = {};

    for (const criterion of Object.keys(words[track] ?? {}).sort()) {
      const text = (words[track]?.[criterion] ?? "").trim();

      if (text.length > 0) {
        inner[criterion] = text;
      }
    }

    sorted[track] = inner;
  }

  return JSON.stringify(sorted);
}

/** The digest the constitution freezes as its `metadata_hash`. */
export async function criteriaDigest(words: CriterionWords): Promise<Uint8Array> {
  const bytes = new Uint8Array(new TextEncoder().encode(canonicalCriteria(words)));

  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

/**
 * Reads a stored or posted value back into the shape above, or null.
 *
 * Anything that is not an object of objects of strings is refused whole rather
 * than partly kept, because a half read set of descriptions would hash to
 * something else and look like tampering when it was only a bad row.
 */
export function asCriterionWords(value: unknown): CriterionWords | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const out: CriterionWords = {};

  for (const [track, inner] of Object.entries(value as Record<string, unknown>)) {
    if (typeof inner !== "object" || inner === null || Array.isArray(inner)) {
      return null;
    }

    out[track] = {};

    for (const [criterion, text] of Object.entries(inner as Record<string, unknown>)) {
      if (typeof text !== "string" || text.length > DESCRIPTION_LIMIT) {
        return null;
      }

      out[track]![criterion] = text;
    }
  }

  return out;
}
