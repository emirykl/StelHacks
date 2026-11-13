import { unstable_cache } from "next/cache";

import { rulesFrom, type Rules } from "./rules";
import { contributionFrom, type Contribution, type Position } from "./sponsor";

/**
 * Contract reads for server rendered pages, answered from Next's data cache.
 *
 * The public testnet RPC answers a simulation in half a second or in seven,
 * with no way of telling which in advance, and a hackathon page asked it
 * several times per render. Every tab click waited for the slowest of them, so
 * the site felt broken on a good connection.
 *
 * Two lifetimes, and the line between them is the lock:
 *
 *   - Frozen. Once the rules are locked the constitution can never change, so
 *     a copy read after the lock is the document for as long as the contract
 *     exists. Cached with no expiry. Whether it is locked is taken from the
 *     indexer's phase; a hackathon the indexer has not seen, or one still in
 *     Draft where `configure` can rewrite it, is always read live.
 *
 *   - Fresh. The running state (extended deadlines) and what each position
 *     pays now (sponsor top ups) do move. Cached for a few seconds and served
 *     stale while revalidating, so a reader never waits on the node and a
 *     change shows within one revalidation.
 *
 * What is cached is the XDR the node returned, not the decoded value, because
 * the cache stores JSON and these documents are full of bigints and bytes.
 *
 * Server only. The browser keeps calling `rulesFor` directly, which is right:
 * a wallet that just signed something wants the chain's answer, not ours.
 */

const rpcUrl = process.env["NEXT_PUBLIC_STELLAR_RPC_URL"];
const passphrase = process.env["NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE"];

/** Long enough to absorb a burst of clicks, short enough that an extension or
    a contribution shows on the next reload or the one after. */
const FRESH_SECONDS = 15;

/**
 * One read only simulation, as the base64 XDR of what the contract returned.
 *
 * Throws rather than returning null when the node fails. A cache stores what a
 * function returns and not what it throws, and a frozen entry holding "the
 * node was down at three in the morning" would be an empty prize table for
 * ever.
 */
async function simulate(contractId: string, method: string, args: string[]): Promise<string> {
  if (rpcUrl === undefined || passphrase === undefined) {
    throw new Error("no RPC configured");
  }

  const [{ Account, Contract, TransactionBuilder, BASE_FEE, xdr }, rpc] = await Promise.all([
    import("@stellar/stellar-sdk/base"),
    import("@stellar/stellar-sdk/rpc"),
  ]);

  const tx = new TransactionBuilder(
    new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"),
    { fee: BASE_FEE, networkPassphrase: passphrase },
  )
    .addOperation(
      new Contract(contractId).call(
        method,
        ...args.map((one) => xdr.ScVal.fromXDR(one, "base64")),
      ),
    )
    .setTimeout(30)
    .build();

  const simulated = await new rpc.Server(rpcUrl).simulateTransaction(tx);

  if (rpc.Api.isSimulationError(simulated) || simulated.result === undefined) {
    throw new Error(`${method} could not be simulated`);
  }

  return simulated.result.retval.toXDR("base64");
}

const frozen = unstable_cache(simulate, ["chain-frozen"], { revalidate: false });
const fresh = unstable_cache(simulate, ["chain-fresh"], { revalidate: FRESH_SECONDS });

/** A cached read decoded, or null when the node could not answer. */
async function read(
  cached: typeof simulate,
  contractId: string,
  method: string,
  args: string[] = [],
): Promise<unknown> {
  try {
    const { scValToNative, xdr } = await import("@stellar/stellar-sdk/base");

    return scValToNative(xdr.ScVal.fromXDR(await cached(contractId, method, args), "base64"));
  } catch {
    return null;
  }
}

/**
 * The phase the contract is in now, from the fresh cache, or null.
 *
 * Read on every page rather than taken from the indexer's row, because the
 * row is only as current as the last sweep, and a sweep that ran late left a
 * hackathon in judging showing Registration. Fifteen seconds stale at worst,
 * and one simulation per hackathon per fifteen seconds at most.
 */
export async function cachedPhaseOf(contractId: string): Promise<number | null> {
  const phase = await read(fresh, contractId, "phase");

  return phase === null || phase === undefined ? null : Number(phase);
}

/**
 * `rulesFor`, from the cache.
 *
 * `phase` is the indexer's, and null when it has none. Anything past Draft has
 * a locked constitution; that is the only case the document is kept forever.
 */
export async function cachedRulesFor(
  contractId: string,
  phase: number | null,
): Promise<Rules | null> {
  const locked = phase !== null && phase >= 1;

  const [constitution, state] = await Promise.all([
    read(locked ? frozen : simulate, contractId, "constitution"),
    read(fresh, contractId, "state"),
  ]);

  return rulesFrom(
    constitution as Record<string, unknown> | null,
    state as Record<string, unknown> | null,
  );
}

/**
 * `positionsOf`, from the cache: what each position pays a winner now.
 *
 * Falls back to the frozen amount where the node could not answer, which is
 * what the uncached version does and for the same reason: a position can only
 * have grown, so the frozen tier is never an overstatement.
 */
export async function cachedPositionsOf(contractId: string, rules: Rules): Promise<Position[]> {
  const { xdr } = await import("@stellar/stellar-sdk/base");

  const worths = await Promise.all(
    rules.tiers.map((tier) =>
      read(fresh, contractId, "payable", [
        xdr.ScVal.scvSymbol(tier.track).toXDR("base64"),
        xdr.ScVal.scvU32(tier.rank).toXDR("base64"),
      ]),
    ),
  );

  return rules.tiers.map((tier, at) => {
    const worth = worths[at];

    return {
      track: tier.track,
      rank: tier.rank,
      worth: typeof worth === "bigint" ? worth : tier.amount,
      frozen: tier.amount,
    };
  });
}

/**
 * `contributionsOf`, from the cache: every contribution, newest first.
 *
 * The count moves and is fresh. Each record is frozen, because the contract
 * files a contribution once under the next index and never writes that index
 * again, so a record read once is that record for good.
 */
export async function cachedContributionsOf(contractId: string): Promise<Contribution[]> {
  const count = await read(fresh, contractId, "sponsorship_count");

  if (typeof count !== "bigint" && typeof count !== "number") {
    return [];
  }

  const { xdr } = await import("@stellar/stellar-sdk/base");

  const records = await Promise.all(
    Array.from({ length: Number(count) }, (_, index) =>
      read(frozen, contractId, "sponsorship", [xdr.ScVal.scvU32(index).toXDR("base64")]),
    ),
  );

  return records
    .map(contributionFrom)
    .filter((record): record is Contribution => record !== null)
    .sort((first, second) => second.at - first.at);
}
