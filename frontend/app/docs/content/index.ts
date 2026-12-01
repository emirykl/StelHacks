import type { ComponentType } from "react";

import { HowItWorks, Introduction, Quickstart } from "./get-started";
import { CommunityVote, Constitution, Lifecycle, PrizeVault, Ranking, SealedJudging } from "./concepts";
import { Builders, Judges, Organizers, Sponsors, Teams } from "./guides";
import { Data, Discretion, Verify } from "./trust";
import { Contracts, Faq, Fees, Glossary } from "./resources";

/** Which body each slug in the nav renders. */
export const CONTENT: Record<string, ComponentType> = {
  introduction: Introduction,
  quickstart: Quickstart,
  "how-it-works": HowItWorks,
  constitution: Constitution,
  lifecycle: Lifecycle,
  "prize-vault": PrizeVault,
  "sealed-judging": SealedJudging,
  "community-vote": CommunityVote,
  ranking: Ranking,
  organizers: Organizers,
  judges: Judges,
  builders: Builders,
  teams: Teams,
  sponsors: Sponsors,
  discretion: Discretion,
  data: Data,
  verify: Verify,
  fees: Fees,
  contracts: Contracts,
  faq: Faq,
  glossary: Glossary,
};
