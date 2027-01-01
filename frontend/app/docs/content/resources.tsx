import Link from "next/link";

import { Callout, Cards, Code, H2, Question, Terms } from "../ui";

export function Fees() {
  return (
    <>
      <H2 id="on-top">Paid on top, never out of the prize</H2>

      <p>
        The platform fee is added <strong>on top of</strong> the prize table rather than taken from
        it. For a 10,000 USDC prize at five percent, the organizer deposits 10,500 and the winners
        receive the full 10,000.
      </p>

      <H2 id="pricing">Pricing</H2>

      <Terms
        rows={[
          ["Under 5,000 dollars", "Free. No platform fee at all."],
          ["5,000 dollars and up", "Five percent of the prize table, paid on top."],
        ]}
      />

      <H2 id="enforced">Enforced by the contract</H2>

      <p>
        The rule is checked by the contract itself, not only by this site. A hackathon with 5,000
        dollars or more in prizes cannot be created without the five percent fee paid to the
        platform. Sponsors can take a free hackathon past 5,000, and from that point each
        contribution pays the five percent fee on itself, never on the organizer&apos;s prize.
      </p>

      <H2 id="locked">Written into the rules</H2>

      <p>
        The fee rate and the address it is paid to are part of the constitution, so they are frozen
        at the lock like everything else. If we change our prices later, a hackathon that has already
        locked keeps the rate it was created with.
      </p>

      <Callout tone="tip" title="Cancelled events pay nothing">
        <p>If a hackathon is cancelled, the fee goes back with the prize.</p>
      </Callout>

      <Cards slugs={["organizers", "prize-vault"]} />
    </>
  );
}

export function Contracts() {
  return (
    <>
      <H2 id="network">Network</H2>

      <p>
        StelHacks runs on the Stellar <strong>testnet</strong> today, with test tokens and no real
        money. Mainnet comes later.
      </p>

      <H2 id="per-event">One pair per hackathon</H2>

      <p>
        Every hackathon is its own <Code>hackathon-core</Code> instance with its own{" "}
        <Code>prize-vault</Code> bound to it. All of them run the same code, identified by
        its wasm hash. You can find a hackathon&apos;s two addresses on its proof page, linked to
        stellar.expert.
      </p>

      <H2 id="entry-points">Main entry points</H2>

      <Terms
        rows={[
          [<Code key="a">publish</Code>, "Lists a locked, funded hackathon. No signature needed."],
          [<Code key="b">advance_phase</Code>, "Moves to the next stage once the deadline has passed. Anyone can call it."],
          [<Code key="c">propose_winners</Code>, "A judge selects the winners of a track."],
          [<Code key="d">answer_winners</Code>, "Another judge accepts or refuses that list."],
          [<Code key="e">finalize_results</Code>, "Makes the result final once judging has ended and every track is decided. Anyone can call it."],
          [<Code key="f">settle_prize</Code>, "Pays one member's share of one place."],
        ]}
      />

      <Callout title="Reproducible builds">
        <p>
          The contracts are built twice from clean and the hashes compared, so the wasm on chain can
          be matched to the source.
        </p>
      </Callout>

      <Cards slugs={["verify", "how-it-works"]} />
    </>
  );
}

export function Faq() {
  return (
    <>
      <H2 id="general">General</H2>

      <Question q="Do I need crypto to take part?">
        You need a Stellar wallet, which is free. Taking part costs only a tiny network fee in XLM
        for the transactions you sign. Prizes are paid in USDC.
      </Question>

      <Question q="Can the organizer change the rules after I sign up?">
        No. The rules are locked before registration opens, and the contract refuses any change.
        Deadline extensions are possible only within limits announced before the lock.
      </Question>

      <Question q="What if the organizer never pays?">
        They cannot hold the prize back. It is in the vault before registration opens, and once the
        result is final anyone can trigger each payout.
      </Question>

      <Question q="Can StelHacks touch the prize?">
        No. The vault has no administrator and no withdraw function. Our only income is the fee
        written into the rules.
      </Question>

      <H2 id="judging">Judging</H2>

      <Question q="Can judges see each other's scores?">
        Yes. The judges share one panel and decide together. Nobody else sees the scores, and they are never published.
      </Question>

      <Question q="Does the AI decide who wins?">
        Only if the judges choose nobody. The AI review helps them compare projects, and its order
        applies to a track that still has no agreed winners when judging closes.
      </Question>

      <Question q="What happens if I miss the judging deadline?">
        The results of the AI review apply to every track that has no agreed winners. You are reminded
        by notification and email before that happens.
      </Question>

      <H2 id="teams">Teams and prizes</H2>

      <Question q="How is a team prize split?">
        Equally, between everybody on the team, and each member is paid directly.
      </Question>

      <Question q="Why didn't I receive my prize?">
        Your wallet probably has no USDC trustline. Add one, and your share can be paid.
      </Question>

      <H2 id="sponsoring">Sponsoring</H2>

      <Question q="Can I add money to somebody else's hackathon?">
        Yes, if its rules allow sponsorship. Use the Sponsor button on the hackathon card or Add to
        the prize on its page. The contribution goes straight into the vault and reaches the
        winners. See <Link href="/docs/sponsors" className="underline underline-offset-2">For sponsors</Link>.
      </Question>

      <Question q="Can a sponsor get its money back?">
        Only if the hackathon is cancelled. Sponsors are then refunded first and in full.
      </Question>

      <H2 id="organizing">Organizing</H2>

      <Question q="How do I run a hackathon?">
        <>
          <Link href="/organize" className="underline underline-offset-2">
            Apply to organize
          </Link>
          . Once approved you can create one.
        </>
      </Question>

      <Cards slugs={["quickstart", "glossary"]} />
    </>
  );
}

export function Glossary() {
  return (
    <>
      <H2 id="terms">Terms</H2>

      <Terms
        rows={[
          ["Constitution", "The locked rulebook of a hackathon: everything that can decide an outcome."],
          ["Digest", "The hash of the constitution. The same digest means the same rules."],
          ["Lock", "The moment the constitution is frozen. After it, the rules cannot change."],
          ["Vault", "The prize-vault contract that holds the prize and pays the winners."],
          ["Track", "A prize category with its own places and amounts."],
          ["Rubric", "The criteria judges score against, each with a weight."],
          ["Screening", "The stage where spam and rule breaches are cleared, before judging."],
          ["AI review", "An automatic reading of every project against the rubric, shown to the judges."],
          ["Trustline", "A Stellar account's permission to hold an asset such as USDC."],
          ["Captain", "The team member who can admit others. Gets an equal share."],
        ]}
      />

      <Cards slugs={["introduction", "faq"]} />
    </>
  );
}
