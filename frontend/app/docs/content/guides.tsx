import Link from "next/link";

import { Callout, Cards, H2, Steps, Terms } from "../ui";

export function Organizers() {
  return (
    <>
      <H2 id="apply">Apply first</H2>

      <p>
        Hackathons are created by approved organizers. Fill in the{" "}
        <Link href="/organize">organizer application</Link> with who you are, the event, its format
        (online, in person or hybrid), a rough date, the prize and the number of people you expect.
        We review every application and you get a notification when it is decided. Once you are
        approved, <strong>Create a hackathon</strong> and the Management Panel appear for you.
      </p>

      <H2 id="run">Running an event</H2>

      <Steps
        items={[
          {
            title: "Write the rules",
            text: "In Draft, set the tracks, the prize for each place, the rubric and its weights, the schedule, the judges, the community share and any discretion you may need later. You can save a draft and come back.",
          },
          {
            title: "Lock them",
            text: "The rules are hashed and frozen. The digest goes on the hackathon page for anyone to compare. From here nothing in them can change.",
          },
          {
            title: "Fund the vault",
            text: "Deposit the full prize table plus the platform fee, if one applies. Sponsors can add to it too. Registration cannot open until it is fully funded.",
          },
          {
            title: "Publish and review applications",
            text: "Approve or reject applicants from the Management Panel. Only people approved before the registration deadline can vote.",
          },
          {
            title: "Screen, then judge",
            text: "Clear spam and rule breaches in Screening, before any score exists. Then judges score and the community votes, under seal.",
          },
          {
            title: "Reveal, finalize and pay",
            text: "Move each stage on once its deadline passes. The contract computes the ranking, and each place is paid out from the vault.",
          },
        ]}
      />

      <Callout tone="warning" title="Decide your discretion before the lock">
        <p>
          Extensions, disqualification and cancellation are only available if you declared them
          before locking. See <Link href="/docs/discretion">Organizer discretion</Link>.
        </p>
      </Callout>

      <H2 id="sponsors">Sponsors</H2>

      <p>
        If your rules allow it, anybody can add to the prize while the event runs. Contributions go
        straight into the vault. A sponsor who wants their name on your page asks for it, and it
        appears only once you approve it from the Management Panel. A sponsor can also propose a
        track of their own, paid in full with the request, which you accept or decline.
      </p>

      <Cards slugs={["fees", "sponsors", "discretion"]} />
    </>
  );
}

export function Judges() {
  return (
    <>
      <H2 id="before">Before judging</H2>

      <p>
        Your wallet address is written into the locked rules as a judge. Connect that wallet, and a{" "}
        <strong>Judging</strong> entry appears in your account menu for every hackathon that names
        you.
      </p>

      <H2 id="scoring">Scoring</H2>

      <Steps
        items={[
          {
            title: "Choose how to review",
            text: "Manual review shows each project with its scoresheet. AI review reads every project first and ranks them against the same rubric, then you score them yourself.",
          },
          {
            title: "Score your projects",
            text: "Score each project against the rubric before judging closes. Your card is encrypted in your browser and sealed until the reveal. Once the deadline passes, no card can be added.",
          },
          {
            title: "Keep your receipt",
            text: "You get a signed receipt for your card. It proves your card was in the tree that was counted.",
          },
          {
            title: "Watch the reveal",
            text: "Every card opens at once, yours included, and anyone can check it against the committed root.",
          },
        ]}
      />

      <H2 id="ai-review">AI review</H2>

      <p>
        AI review is optional and has two modes. <strong>Quick first</strong> reads each
        project&apos;s write up, technical overview, README and repository structure, ranks them,
        and lets you choose how many go on to a deep review or to you. <strong>Deep from the
        start</strong> reads the source code of every project straight away. It is the most
        thorough and the slowest.
      </p>

      <p>
        Either way the AI does not remove any project or choose a winner. Every project stays in
        the list, and the only scores that count are the ones you sign.
      </p>

      <Callout title="Your signature carries weight">
        <p>
          A disqualification or a cancellation needs judge signatures, not just the organizer&apos;s
          word. The threshold is set in the locked rules.
        </p>
      </Callout>

      <Cards slugs={["sealed-judging", "discretion"]} />
    </>
  );
}

export function Builders() {
  return (
    <>
      <H2 id="read-first">Read the rules first</H2>

      <p>
        The prize, the rubric, the community share and the deadlines are fixed by the time
        registration opens. Everything is on the hackathon&apos;s Details tab. Results shows how many
        places are rewarded and what each one pays.
      </p>

      <H2 id="taking-part">Taking part</H2>

      <Steps
        items={[
          {
            title: "Apply",
            text: "Every hackathon is by application. You will be notified when the organizer decides.",
          },
          {
            title: "Form a team",
            text: (
              <>
                Start your own team or join one from <strong>Find a team</strong>. See{" "}
                <Link href="/docs/teams">Teams</Link>.
              </>
            ),
          },
          {
            title: "Submit",
            text: "Submit before the deadline with your repository, demo and description. A link and a hash of what you handed in go on chain, so nobody can swap it later.",
          },
          {
            title: "Vote",
            text: "If you were approved before the registration deadline, you get ten points to spread across up to three projects. You may back your own.",
          },
        ]}
      />

      <H2 id="if-disqualified">If you are disqualified</H2>

      <p>
        A disqualification comes with a reason on chain and an appeal window. The ranking waits
        until every open case is resolved.
      </p>

      <Callout tone="warning" title="Get paid">
        <p>
          A team prize is split equally and paid to each member&apos;s wallet. Make sure yours can
          receive USDC by adding a trustline before results are final.
        </p>
      </Callout>

      <Cards slugs={["teams", "community-vote"]} />
    </>
  );
}

export function Sponsors() {
  return (
    <>
      <p>
        Sponsoring a hackathon puts money into its prize vault, where it can only go to the winners.
        Nobody, the organizer and StelHacks included, can take it out for anything else.
      </p>

      <H2 id="when">When you can sponsor</H2>

      <p>
        A hackathon accepts contributions only if its locked rules allow them, from the moment
        registration opens until the reveal. A contribution made after the build has started still
        reaches the winners; the page says so before you sign, because the teams chose their work
        when the prize was smaller.
      </p>

      <H2 id="how">Three ways to contribute</H2>

      <Terms
        rows={[
          ["Add to the prize", "Spread an amount across the places, either evenly or in proportion to what each place already pays."],
          ["Back one place", "Put the whole amount on a single place, such as first prize in one track."],
          ["Propose a track", "Ask for a category of your own and pay for it with the request. The organizer accepts or declines. A declined request returns all of the money in the same transaction. Your track is judged with the rubric and judges already in the rules."],
        ]}
      />

      <H2 id="fee">The fee</H2>

      <p>
        On a hackathon with 5,000 dollars or more in prizes, your contribution carries the same five
        percent platform fee, charged <strong>on top</strong>. The prize grows by exactly the amount
        you enter, and the panel shows the fee before you sign. You only ever pay the fee on your
        own contribution, never the organizer&apos;s.
      </p>

      <p>
        A hackathon under 5,000 dollars is free, and contributions to it are free while its prize
        pool stays under that line. A contribution that takes the pool to 5,000 or more pays the
        five percent fee on itself only, and the panel tells you before you sign.
      </p>

      <H2 id="credit">Being credited</H2>

      <p>
        Every contribution appears under the prizes with the address it came from. To show a name
        instead, ask for credit when you contribute. The name appears once the organizer approves it.
      </p>

      <H2 id="refunds">Refunds</H2>

      <p>
        A contribution cannot be withdrawn. If the hackathon is cancelled, sponsors are refunded
        first and in full, before anything returns to the organizer.
      </p>

      <Cards slugs={["prize-vault", "fees"]} />
    </>
  );
}

export function Teams() {
  return (
    <>
      <H2 id="two-signatures">Why it takes two signatures</H2>

      <p>
        Joining a team is one transaction that both the captain and the new member have to sign.
        They are rarely at the same keyboard, so one of them signs first and the other completes it
        later. Nothing in our database can put anybody on a team. Only the chain does that.
      </p>

      <H2 id="ways-in">Two ways in</H2>

      <Terms
        rows={[
          [
            "Request to join",
            "You ask a team from Find a team and sign your half right away. The team is notified, and the captain accepts by signing theirs, which submits the whole thing.",
          ],
          [
            "Invitation",
            "A team member invites your address. You are notified, and accepting means signing your half and handing it to the captain to submit.",
          ],
        ]}
      />

      <H2 id="captain">The captain</H2>

      <p>
        The captain can admit people. That is all. The prize is split equally, and the captain&apos;s
        share is the same as everyone else&apos;s.
      </p>

      <H2 id="size">Team size</H2>

      <p>
        Each hackathon sets its own maximum team size, and whether one person can be on more than
        one team. Both are in the locked rules.
      </p>

      <Callout title="Notifications need a linked wallet">
        <p>
          Invitations and requests are addressed to wallets. Link your wallet to your account in
          Settings, or you will not be notified.
        </p>
      </Callout>

      <Cards slugs={["builders", "ranking"]} />
    </>
  );
}
