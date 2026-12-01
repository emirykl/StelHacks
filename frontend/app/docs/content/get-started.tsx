import Link from "next/link";

import { Callout, Cards, Features, H2, Steps } from "../ui";

export function Introduction() {
  return (
    <>
      <p>
        StelHacks runs hackathons on <strong>Stellar</strong>. Every event is a pair of Soroban
        contracts. The rules are hashed and frozen before anybody signs up, the prize sits in a
        vault nobody can withdraw from, and the contract computes the winners from the formula
        that was announced. You do not have to trust us, the organizer or the judges. You can
        check what happened yourself.
      </p>

      <H2 id="why">Why it exists</H2>

      <p>
        On most platforms the result is a post. The organizer collects scores in a spreadsheet,
        announces the winners and sends the prize later, if at all. Nobody outside can tell whether
        the rubric was the one advertised, whether a late score was added, or whether the money was
        ever there.
      </p>

      <p>StelHacks moves each of those steps somewhere it can be checked:</p>

      <ul>
        <li>The rules are frozen into a document whose digest anyone can compare.</li>
        <li>The prize must be fully deposited before registration can open.</li>
        <li>Judge scores and community votes stay sealed until every one of them opens at once.</li>
        <li>The ranking is computed on chain, and the vault pays each winner directly.</li>
      </ul>

      <H2 id="what-you-get">What StelHacks gives you</H2>

      <Features
        items={[
          {
            title: "Rules that cannot change",
            text: "Tracks, prizes, rubric, schedule and judges are hashed at the lock. Later edits are refused.",
          },
          {
            title: "A prize that is really there",
            text: "Registration stays closed until the whole prize table is in the vault.",
          },
          {
            title: "Sealed scores and votes",
            text: "Nobody sees a score or a ballot before the reveal, so nobody votes tactically.",
          },
          {
            title: "Payouts to every member",
            text: "A team prize is split equally and each member's wallet is paid directly.",
          },
        ]}
      />

      <H2 id="start">Where to start</H2>

      <Cards slugs={["quickstart", "how-it-works", "organizers", "verify"]} />

      <Callout tone="tip" title="Want to run an event?">
        <p>
          Hackathons are created by approved organizers.{" "}
          <Link href="/organize" className="underline underline-offset-2">
            Apply to organize
          </Link>{" "}
          and we will get back to you.
        </p>
      </Callout>
    </>
  );
}

export function Quickstart() {
  return (
    <>
      <p>
        This is the path for somebody taking part. Organizers start with the{" "}
        <Link href="/docs/organizers">organizer guide</Link> instead.
      </p>

      <H2 id="steps">Five steps</H2>

      <Steps
        items={[
          {
            title: "Sign in",
            text: "Sign in with your Google or GitHub account, then pick a username. Your profile is created the first time you save it.",
          },
          {
            title: "Connect a wallet",
            text: (
              <>
                Connect a Stellar wallet such as Freighter from the header. It links to your account
                as soon as you sign the challenge. One address belongs to one account.
              </>
            ),
          },
          {
            title: "Pick a hackathon and read the rules",
            text: (
              <>
                Browse <Link href="/hackathons">Hackathons</Link>. The Details tab shows the tracks,
                the prize for each place, the rubric and the schedule. All of it is fixed once
                registration opens.
              </>
            ),
          },
          {
            title: "Apply and find a team",
            text: "Every event admits people by application. Once you are approved, start a team or ask to join one from the Find a team tab.",
          },
          {
            title: "Submit before the deadline",
            text: "Submit your project from the hackathon page once your team is set. A link and a hash of what you handed in go on chain, so nobody can swap it afterwards.",
          },
        ]}
      />

      <Callout title="You need a wallet">
        <p>
          Everything that counts is signed by your wallet: applying, joining a team, submitting and
          voting. There is no custodial wallet, and nobody signs on your behalf.
        </p>
      </Callout>

      <H2 id="next">Next</H2>

      <Cards slugs={["builders", "teams"]} />
    </>
  );
}

export function HowItWorks() {
  return (
    <>
      <H2 id="two-contracts">Two contracts</H2>

      <p>
        Each hackathon is one instance of <strong>hackathon-core</strong> and one of{" "}
        <strong>prize-vault</strong>. Deliberately few, so there is little to audit.
      </p>

      <Features
        items={[
          {
            title: "hackathon-core",
            text: "The authority. It holds the locked rules, runs the stages, records submissions, scorecards and ballots, computes the ranking and tells the vault when to pay.",
          },
          {
            title: "prize-vault",
            text: "The money. Anyone can deposit at any stage. It pays out only when the core it was bound to says so. It has no administrator and no withdraw function.",
          },
        ]}
      />

      <H2 id="one-document">One locked document</H2>

      <p>
        Everything that decides an outcome lives in the <Link href="/docs/constitution">constitution</Link>.
        It is hashed at the lock, and the digest is shown on the hackathon page. If two people hold
        the same digest, they are reading the same rules.
      </p>

      <H2 id="stages">Stages that only move forward</H2>

      <p>
        A hackathon moves through nine <Link href="/docs/lifecycle">stages</Link>, one at a time and
        never back. Each stage opens exactly one door: funding, then registration, then screening,
        judging, reveal and payout. The contract refuses to skip a stage.
      </p>

      <Steps
        items={[
          { title: "Draft", text: "The organizer writes the rules. Anything can still change." },
          { title: "Funding", text: "The rules are locked and the full prize goes into the vault." },
          { title: "Open", text: "People apply, teams form and projects come in." },
          { title: "Screening", text: "Spam and rule breaches are cleared before any score exists." },
          { title: "Judging", text: "Judges score and the community votes, both under seal." },
          { title: "Reveal", text: "Every scorecard and ballot opens at once." },
          { title: "Finalization", text: "The contract computes the ranking from the locked formula." },
          { title: "Settlement", text: "The vault pays each winner directly." },
          { title: "Completed", text: "Nothing can change. The page is the record." },
        ]}
      />

      <H2 id="off-chain">What happens off chain</H2>

      <p>
        Profiles, team pages, banners and notifications live in our database because they decide
        nothing. When the database and the chain disagree, the chain is right.{" "}
        <Link href="/docs/data">What we store</Link> lists everything that lives off chain.
      </p>

      <H2 id="your-part">Your part</H2>

      <p>What you do depends on why you are here. Each guide is a short list of steps.</p>

      <Cards slugs={["organizers", "judges", "builders", "verify"]} />
    </>
  );
}
