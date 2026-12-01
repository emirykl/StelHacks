import Link from "next/link";

import { Callout, Cards, H2, Terms } from "../ui";

export function Constitution() {
  return (
    <>
      <p>
        The constitution is the hackathon's rulebook, held by the contract. It contains everything
        that can decide who wins or how much they get, and nothing else.
      </p>

      <H2 id="whats-in-it">What is in it</H2>

      <Terms
        rows={[
          ["Tracks", "Each prize category and the prize for every place in it."],
          ["Prize asset", "The token the prize is paid in. New hackathons use USDC."],
          ["Rubric", "The criteria judges score against and the weight of each one."],
          ["Split", "How much of the result comes from judges and how much from the community vote, anywhere from 0 to 100 percent."],
          ["Schedule", "Every deadline, from registration to the end of judging."],
          ["Judges", "The addresses allowed to score, and how many signatures heavier decisions need."],
          ["Discretion", "How far deadlines may be extended, and the disqualification and cancellation policies."],
          ["Platform fee", "The StelHacks fee rate and where it is paid."],
        ]}
      />

      <H2 id="the-lock">The lock</H2>

      <p>
        While a hackathon is in Draft, the organizer can change anything. Locking hashes the whole
        document and freezes it. From then on the contract reads every rule from the frozen copy,
        and any call that would change it is refused.
      </p>

      <p>
        The digest is shown on the hackathon page. Two people holding the same digest are reading
        the same rules, down to the last weight in the rubric.
      </p>

      <Callout tone="tip" title="Extensions do not change the digest">
        <p>
          An announced extension moves the schedule in force, which is held separately. The
          schedule announced at the lock stays exactly as it was hashed, so you can see both and
          compare them.
        </p>
      </Callout>

      <Cards slugs={["lifecycle", "discretion"]} />
    </>
  );
}

export function Lifecycle() {
  const stages: [string, string][] = [
    ["Draft", "The organizer writes the rules. Nothing is binding and anything can still change."],
    ["Funding", "The rules are locked. The prize goes into the vault, and registration cannot open until the whole prize table is there."],
    ["Open", "The event runs. People apply, teams form and projects come in."],
    ["Screening", "The organizer clears spam and rule breaches before a single score exists to sway the decision."],
    ["Judging", "Judges score and eligible wallets vote, both under seal."],
    ["Reveal", "Every scorecard and every ballot opens at once."],
    ["Finalization", "The contract computes the ranking from the locked formula. It accepts no ranking from anywhere else."],
    ["Settlement", "The vault pays the winners, one place at a time."],
    ["Completed", "Nothing can change. The page is the record."],
  ];

  return (
    <>
      <H2 id="stages">The stages, in order</H2>

      <Terms rows={stages.map(([name, what], index) => [`${index + 1}. ${name}`, what])} />

      <p>
        The hackathon page uses plainer names for some of these stages. Screening appears as
        Eligibility review, Finalization as Ranking, Settlement as Paying out and Completed as
        Finished. They refer to the same stages.
      </p>

      <H2 id="moving-on">Moving to the next stage</H2>

      <p>
        A stage ends when its deadline passes. Advancing to the next stage needs no special
        permission, because the condition is already settled on chain. That way an organizer
        cannot sit on a funded hackathon or on a prize somebody earned.
      </p>

      <H2 id="cancelled">Cancelled</H2>

      <p>
        Cancelled is the only way off that line. Before submissions open, the organizer alone can
        cancel. After that, a cancellation needs the judge threshold declared before the lock, and
        once the ranking exists nobody can cancel. The vault is emptied: sponsors are paid back
        first and in full, and the rest, platform fee included, returns to the organizer.
      </p>

      <Cards slugs={["prize-vault", "discretion"]} />
    </>
  );
}

export function PrizeVault() {
  return (
    <>
      <H2 id="what-it-does">What it does</H2>

      <p>
        Every hackathon has its own vault, and each vault is bound to one hackathon when it is
        created. It takes deposits and pays out when that hackathon says so. It has{" "}
        <strong>no administrator and no withdraw function</strong>, so there is no key, ours
        included, that can move the money anywhere else.
      </p>

      <H2 id="funding">Funding</H2>

      <ul>
        <li>Anyone can deposit, at any stage: the organizer, a sponsor or a fan.</li>
        <li>Registration stays closed until the vault holds the full prize table plus any platform fee.</li>
      </ul>

      <H2 id="payout">Payout</H2>

      <p>
        Once the ranking is final, each prize is paid one place at a time, and each team member's
        share is a separate transfer. A wallet that cannot receive the asset, for example one
        without a USDC trustline, holds up only its own payment and never anybody else's.
      </p>

      <Callout tone="warning" title="Add a USDC trustline before you win">
        <p>
          A Stellar account needs a trustline to receive USDC. Most wallets add one in a single
          step. Without it, your share waits until you add one.
        </p>
      </Callout>

      <H2 id="closing">Closing</H2>

      <p>
        The vault is empty exactly when the hackathon completes. After a cancellation, sponsors
        get their contributions back first and in full, and whatever remains returns to the
        organizer. Nothing was paid out, so no fee is kept.
      </p>

      <Cards slugs={["ranking", "fees"]} />
    </>
  );
}

export function SealedJudging() {
  return (
    <>
      <H2 id="why-seal">Why seal anything</H2>

      <p>
        A score that can be read before the others are in becomes a signal people react to.
        Judges anchor on each other, and teams lobby the judge who is behind. Sealing means
        nobody, including the organizer, sees any score until all of them open together.
      </p>

      <H2 id="how">How it works</H2>

      <ul>
        <li>
          A judge's scorecard is encrypted in the browser with a time lock that opens only after the
          judging deadline frozen on chain.
        </li>
        <li>
          When the judging window closes, all the scorecards are committed as one Merkle root. Only
          the root goes on chain.
        </li>
        <li>
          At the reveal, every card is published with its inclusion proof. The contract refuses any
          card that does not sit under the committed root.
        </li>
      </ul>

      <H2 id="receipt">Your receipt</H2>

      <p>
        Every judge keeps a signed receipt for their card. It proves the card was in the tree that
        was counted. If a card is missing at the reveal, the receipt shows it was left out.
      </p>

      <H2 id="modes">Judging modes</H2>

      <Terms
        rows={[
          ["Easy", "The mode every hackathon uses today. A sealer service collects the encrypted cards and commits the root. Its address is named in the locked rules, so everybody knows who holds that role before the event starts."],
          ["Strict", "Planned. Judges would commit for themselves, with no sealer involved. It is not yet available when creating a hackathon."],
        ]}
      />

      <Cards slugs={["community-vote", "judges"]} />
    </>
  );
}

export function CommunityVote() {
  return (
    <>
      <H2 id="ballot">The ballot</H2>

      <p>
        Every eligible wallet gets a number of points, <strong>ten by default</strong>, and spreads
        them across one to three projects. A voter spends all of their points or none of them.
        Backing your own project is allowed.
      </p>

      <H2 id="who-votes">Who can vote</H2>

      <p>
        Everybody approved before the registration deadline. Taking part is always by
        application, so the voters are admitted one approval at a time, and that approval is the
        defence against fake accounts. Somebody approved late can still take part but cannot vote,
        so nobody can admit voters after seeing how the vote would go.
      </p>

      <H2 id="when">When it runs</H2>

      <p>
        The vote is a window inside the judging stage, usually opened right after presentations.
        Ballots are sealed the same way scorecards are, and both open together at the reveal. The
        crowd never votes with the judges&apos; table in front of it.
      </p>

      <H2 id="recount">Anyone can recount</H2>

      <p>
        Ballots are signed off chain and committed as a Merkle root when the window closes. At the
        reveal every ballot is published, so anybody can recount the tally from the ballots alone.
      </p>

      <Cards slugs={["ranking", "sealed-judging"]} />
    </>
  );
}

export function Ranking() {
  return (
    <>
      <H2 id="formula">The formula</H2>

      <p>
        Each project&apos;s score combines its weighted judge score and its share of community points,
        using the split in the constitution. The contract computes it in full precision and only
        the interface rounds, because a fraction dropped twice is enough to decide a close result.
      </p>

      <H2 id="ties">Ties</H2>

      <p>
        Ties are broken by a chain of rules declared before the lock: the higher judge score, the
        higher score on a named criterion, or the higher community score, in whatever order the
        organizer chose. Every chain ends with submission order, which always separates two
        projects, so a tie is settled by a rule everybody could read in advance. The proof page
        names the step that decided it.
      </p>

      <H2 id="finalize">Finalizing</H2>

      <p>
        The ranking can only be finalized after the reveal, and not while a disqualification case
        is still open. Once it is final, it cannot change and the event can no longer be cancelled.
      </p>

      <H2 id="split">Team prizes</H2>

      <p>
        A prize is <strong>split equally</strong> between everybody on the winning team, and the
        vault pays each member&apos;s wallet directly. The captain gets the same share as everyone
        else. Being captain means you can admit people to the team, and nothing else.
      </p>

      <Callout tone="tip">
        <p>
          You can follow every payment on the hackathon&apos;s Results tab and on any Stellar explorer.{" "}
          <Link href="/docs/verify">Verify it yourself</Link> shows how.
        </p>
      </Callout>

      <Cards slugs={["prize-vault", "verify"]} />
    </>
  );
}
