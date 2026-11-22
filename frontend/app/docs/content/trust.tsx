import { Callout, Cards, H2, Steps, Terms } from "../ui";

export function Discretion() {
  return (
    <>
      <p>
        Real events need room to manoeuvre: an outage, a plagiarised entry, a sponsor pulling out.
        Every one of those powers exists here, but only within limits announced before the lock,
        and each use leaves a reason on chain.
      </p>

      <H2 id="extensions">Deadline extensions</H2>

      <ul>
        <li>A closing deadline can be pushed back, never pulled in, and never after it has passed.</li>
        <li>How many times and by how much is declared before the lock, separately for each deadline.</li>
        <li>Opening times cannot move at all, because moving them changes who could take part.</li>
      </ul>

      <H2 id="disqualification">Disqualification</H2>

      <p>
        A case can be opened at any point from Screening through the Reveal. It needs the judge
        threshold from the locked rules, the team gets an appeal window, and the ranking cannot be
        finalized while any case is open.
      </p>

      <H2 id="cancellation">Cancellation</H2>

      <Terms
        rows={[
          ["Draft and Funding", "The organizer can cancel alone."],
          ["Open to Reveal", "Only under the cancellation policy declared before the lock, with the judge threshold."],
          ["Finalization onward", "Not possible. Once winners exist, their prize is theirs."],
        ]}
      />

      <p>
        On cancellation, sponsors get their contributions back first and in full, and the rest
        returns to the organizer.
      </p>

      <Callout tone="tip" title="What it cannot do">
        <p>
          No route lets anybody change the rubric, the prizes, the judges or the result after the
          lock, and none moves money out of the vault except to winners or, after a cancellation,
          back to the people who put it in.
        </p>
      </Callout>

      <Cards slugs={["constitution", "verify"]} />
    </>
  );
}

export function Data() {
  return (
    <>
      <H2 id="rule">The rule</H2>

      <p>
        Our database makes the site fast and pleasant to use, and it is <strong>never the
        authority</strong>. No key we hold can move money or change a result. Every table that
        mirrors the chain can be dropped and rebuilt by replaying events from the start.
      </p>

      <H2 id="stored">What lives off chain</H2>

      <Terms
        rows={[
          ["Profile", "Username, display name, bio, links, location and avatar. Shown publicly on your profile."],
          ["Wallet links", "Which addresses you proved you hold, by signing a challenge."],
          ["Presentation", "Hackathon banners, logos, descriptions and project pages."],
          ["Teams", "Pending invitations and requests to join. Membership itself is on chain."],
          ["Sealed work", "Scorecards and ballots, as time-lock ciphertext nobody can open before the judging deadline, us included."],
          ["Notifications", "Notes about things that happened to you, visible only to you."],
          ["Organizer applications", "What you told us when applying, visible to you and our reviewers."],
        ]}
      />

      <H2 id="deleting">Deleting your account</H2>

      <p>
        You can delete your account from Settings. Your profile, wallet links and notifications go
        with it. What you signed on chain stays on chain, because nobody can remove it.
      </p>

      <Cards slugs={["verify", "how-it-works"]} />
    </>
  );
}

export function Verify() {
  return (
    <>
      <p>
        You do not need an account or a wallet to check a hackathon. Everything below is public.
      </p>

      <H2 id="proof-page">The proof page</H2>

      <p>
        Every hackathon has a proof page at <strong>/hackathons/&lt;slug&gt;/proof</strong>. It shows,
        on one page, the locked rules and their digest, the money in the vault, who is responsible
        for what, every entry, the roots of the sealed work and the result.
      </p>

      <H2 id="checks">What to check</H2>

      <Steps
        items={[
          {
            title: "The rules",
            text: "Compare the constitution digest with the one announced when the event launched. If they match, the rules have not changed.",
          },
          {
            title: "The money",
            text: "Open the vault on a Stellar explorer and check that its balance covers the prize table.",
          },
          {
            title: "The entries",
            text: "Each submission is pinned on chain with a hash of what was handed in.",
          },
          {
            title: "The sealed work",
            text: "After the reveal, every scorecard and ballot should sit under the Merkle root committed when judging closed.",
          },
          {
            title: "The result",
            text: "Recompute the ranking from the revealed cards and ballots with the locked formula, then follow each payout transaction to the winners' wallets.",
          },
        ]}
      />

      <Callout title="Where the trust remains">
        <p>
          In Easy judging mode a sealer service commits the scorecards. Its address is named in the
          locked rules, and signed receipts with inclusion proofs make any omission visible.
        </p>
      </Callout>

      <Cards slugs={["contracts", "sealed-judging"]} />
    </>
  );
}
