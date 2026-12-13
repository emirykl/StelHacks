import type { VoteChoice } from "@stelhacks/sdk";

import { core } from "./core.js";

/**
 * How large a ballot is at one hackathon, read from the frozen rules.
 *
 * The contract is the authority on this and refuses a ballot that does not fit,
 * but it only gets to say so at the reveal, weeks after the voter pressed send.
 * By then the ballot is sealed under a published root and there is nothing
 * anybody can do about it. So the same check runs here, on intake, where a
 * refusal is still an answer somebody can act on.
 *
 * Cached for the life of the process, which is safe in the one direction that
 * matters: these values are inside the constitution, and a constitution that
 * could be edited after the lock would make the whole product meaningless.
 */
const known = new Map<string, BallotRules>();

export interface BallotRules {
  /** The points one wallet has to place, all of which it must spend. */
  power: number;
  /** The most projects one ballot may be spread across. */
  maxChoices: number;
}

export async function ballotRules(contract: string): Promise<BallotRules> {
  const held = known.get(contract);
  if (held !== undefined) {
    return held;
  }

  const read = (await core(contract).constitution()).result;

  if (!read.isOk()) {
    throw new Error(`${contract} has no readable constitution yet`);
  }

  const { vote } = read.unwrap();
  const rules = { power: Number(vote.power), maxChoices: Number(vote.max_choices) };

  known.set(contract, rules);

  return rules;
}

/** Whether this ballot spends exactly what the rules hand out, no wider than
 * they allow. The shape itself — order, repeats, positive weights — is settled
 * before this is asked. */
export function fits(choices: readonly VoteChoice[], rules: BallotRules): boolean {
  if (choices.length > rules.maxChoices) {
    return false;
  }

  const spent = choices.reduce((total, choice) => total + choice.weight, 0);

  return spent === rules.power;
}

/**
 * Whether the AI stands in at this hackathon, and the rubric of each track.
 *
 * Frozen like the ballot's size, so cached the same way. The rubric is what
 * orders an AI card's scores, and the same order is what the contract hashes.
 */
export interface AiRules {
  aiStandsIn: boolean;
  rubrics: Map<string, string[]>;
  /** Every judge and the tracks they score, for the closing reminders. */
  judges: { judge: string; tracks: string[] }[];
}

const aiKnown = new Map<string, AiRules>();

export async function aiRules(contract: string): Promise<AiRules> {
  const held = aiKnown.get(contract);
  if (held !== undefined) {
    return held;
  }

  const read = (await core(contract).constitution()).result;

  if (!read.isOk()) {
    throw new Error(`${contract} has no readable constitution yet`);
  }

  const constitution = read.unwrap();
  const rules: AiRules = {
    aiStandsIn: constitution.ai_stands_in === true,
    rubrics: new Map(
      constitution.tracks.map((track) => [
        String(track.id),
        track.criteria.map((criterion) => String(criterion.id)),
      ]),
    ),
    judges: constitution.judges.map((one) => ({
      judge: String(one.judge),
      tracks: one.tracks.map(String),
    })),
  };

  aiKnown.set(contract, rules);

  return rules;
}
