/**
 * Check a published hackathon result without trusting anybody who published it.
 *
 * Run against a finished hackathon:
 *
 *     npx tsx examples/verify-result.ts C<contract id> payments
 *
 * Nothing here reads a database. It proves the rules are the rules that were
 * locked, shows who settled the track's winners, and checks that the result the
 * vault pays on is that same list. How judges scored is not published, so it is
 * not something this can recompute.
 */

import { HackathonCore, hashConstitution, PickStatus, toHex } from "../src/index.js";

const [contractId, track] = process.argv.slice(2);

if (contractId === undefined || track === undefined) {
  throw new Error("usage: verify-result.ts <contract id> <track>");
}

const core = new HackathonCore({
  contractId,
  networkPassphrase: "Test SDF Network ; September 2015",
  rpcUrl: "https://soroban-testnet.stellar.org",
});

// The rules, and the proof they are the rules that were locked. Everything
// after this is only meaningful because this line passed.
const constitution = (await core.constitution()).result.unwrap();
const published = (await core.constitution_hash()).result.unwrap();

if (toHex(hashConstitution(constitution)) !== published.toString("hex")) {
  throw new Error("the rules being served are not the rules that were locked");
}

const pick = (await core.winners({ track })).result.unwrap();
const ranking = (await core.ranking({ track })).result.unwrap();

console.log(
  pick.status === PickStatus.ByAi
    ? "The judges left this track open, so the AI review's order stands."
    : `Proposed by ${pick.proposed_by}, agreed by ${pick.agreed}, refused by ${pick.refused}.`,
);
console.log(ranking.map((placement) => `${placement.rank}. team ${placement.team}`).join("\n"));

const agree =
  pick.teams.length === ranking.length &&
  ranking.every((placement, at) => placement.team === pick.teams[at]);

console.log(agree ? "\nThe result is the list that was settled." : "\nThey disagree.");
process.exitCode = agree ? 0 : 1;
