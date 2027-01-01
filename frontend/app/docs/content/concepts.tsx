import Link from "next/link";

import { Callout, Cards, H2, Steps, Terms } from "../ui";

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
    ["Screening", "The organizer clears spam and rule breaches before judging starts."],
    ["Judging", "Judges review the projects and choose the winners of each track."],
    ["Finalization", "The winners are final. It lasts until payouts open, usually a few minutes."],
    ["Settlement", "The vault pays the winners, one place at a time."],
    ["Completed", "Nothing can change. The page is the record."],
  ];

  return (
    <>
      <H2 id="stages">The stages, in order</H2>

      <Terms rows={stages.map(([name, what], index) => [`${index + 1}. ${name}`, what])} />

      <p>
        The hackathon page uses plainer names for some of these stages. Screening appears as
        Eligibility review, Finalization as Results, Settlement as Paying out and Completed as
        Finished. They refer to the same stages. New hackathons pass through Screening in about a
        minute, so their pages go straight from Open to Judging.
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
        once the winners are final nobody can cancel. The vault is emptied: sponsors are paid back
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
        Once the winners are final, each prize is paid one place at a time, and each team member's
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

export function Judging() {
  return (
    <>
      <H2 id="who-decides">Who decides</H2>

      <p>
        The judges named in the locked rules choose the winners of each track. They work in a shared
        panel where they see each other&apos;s scores and notes, and the AI review of every project.
        Scores help them talk it through. They do not bind the result, and they are never published.
      </p>

      <H2 id="agreeing">Agreeing on the winners</H2>

      <Steps
        items={[
          {
            title: "One judge selects the winners",
            text: "They choose a project for each rewarded place in the track and sign the list with their wallet.",
          },
          {
            title: "The other judges answer",
            text: "They are notified on the site and by email, and accept or refuse the list.",
          },
          {
            title: "More than half have to agree",
            text: "Three judges need two, two judges need both, and a judge alone on a track decides alone. If too many refuse, the winners are selected again.",
          },
        ]}
      />

      <H2 id="nobody-chose">If the judges choose nobody</H2>

      <p>
        Judges are reminded before judging closes. If a track still has no agreed winners by then, the
        order of the AI review applies to it, so a prize is never left waiting. The page says so when
        that happens.
      </p>

      <H2 id="on-chain">What goes on chain</H2>

      <p>
        Each proposed list, every judge&apos;s answer and the final winners. The contract accepts them
        only from the judges in the locked rules, and it accepts the AI&apos;s order only after judging
        has closed and only for a track nobody decided.
      </p>

      <Cards slugs={["ranking", "judges"]} />
    </>
  );
}

export function Ranking() {
  return (
    <>
      <H2 id="finalize">Final results</H2>

      <p>
        Judges may finish early, but the result becomes final on the date judging ends, once every
        track has its winners. It waits while a disqualification case is still open. Once it is final, it cannot
        change and the event can no longer be cancelled.
      </p>

      <H2 id="shown">What is shown</H2>

      <p>
        The winners of each track, their place and their prize. Scores stay with the judges.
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
