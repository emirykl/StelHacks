/**
 * Read and check a StelHacks hackathon from chain data alone.
 *
 * Everything here works from what the contracts published: the locked rules,
 * the entries pinned at the deadline, the lists of winners the judges signed,
 * and the payments that followed them. Scores are not among them. Judges keep
 * those to themselves, so what can be checked is who decided and what was paid,
 * not how anybody marked.
 *
 * The digests it computes are checked against the same committed fixtures the
 * contract's own tests use, so a value hashed here is the value the chain
 * stored, and neither side can drift without a suite going red.
 */

export {
  encode,
  hashConstitution,
  hashSubmissionMetadata,
  type Digest,
} from "./hashing.js";
export {
  decodeEvent,
  decodeEvents,
  knownEvents,
  type DecodedEvent,
  type UnknownEvent,
  type RawEvent,
} from "./events.js";
export { MAX_CRITERION_SCORE, MAX_WEIGHTED_SCORE, WEIGHT_TOTAL_BPS } from "./scale.js";
export { validateSubmission, type SubmissionProblem } from "./submission.js";
export { toHex, fromHex } from "./hex.js";
export { spec } from "./spec.js";

export { Client as HackathonCore } from "hackathon-core";
export { Client as PrizeVault } from "prize-vault";
/* A value rather than a type, because a phase read off the chain arrives as a
   number and the name is what anybody reading a log or a page wants. */
export { Phase, PickStatus } from "hackathon-core";
export type {
  Constitution,
  DiscretionPolicy,
  ExtensionPolicy,
  HackathonState,
  JudgeAssignment,
  Placement,
  PrizeTier,
  Schedule,
  Submission,
  SubmissionMetadata,
  SubmissionRequirements,
  Track,
  VotePolicy,
  WinnerPick,
} from "hackathon-core";
