import { Measure } from "../../components/primitives";
import { OnChain } from "./on-chain";
import { windowsOf } from "../../../lib/rules";
import { WEIGHT_TOTAL_BPS } from "../../../lib/constitution";
import { prizeLabel, units, worthOf } from "../../../lib/money";
import { Sponsor } from "./sponsor";
import { TokenMark } from "../../components/token";
import { backersOf } from "../../../lib/backers";
import { cachedContributionsOf, cachedPositionsOf } from "../../../lib/cached-chain";
import { canSponsor, type Position } from "../../../lib/sponsor";
import { codeFor } from "../../../lib/prizes";
import { titleOf } from "../../../lib/words";
import type { HackathonDetail } from "../../../lib/chain";
import type { Rules } from "../../../lib/rules";

/**
 * Everything about a hackathon that is not a person and not a build.
 *
 * Read as a document, so it is laid out as one: a contents list down the side
 * and the sections themselves in order beside it. Somebody deciding whether to
 * enter is looking for one thing at a time, usually the prize or the deadline
 * or whether their idea counts, and a page they have to scroll to find out what
 * is on it is a page they scroll past.
 *
 * The sections are the ones the contract can actually answer. Everything below
 * the introduction is read from the frozen document on this request rather than
 * written by us: the prize table, the weights, the quorum, the team limit. That
 * is the difference between a hackathon page and a poster.
 *
 * It is set almost entirely in the interface face. An earlier version put the
 * values in tracked out monospaced capitals, which is the chain's voice, on the
 * theory that they came from the chain. They do, but a reader cannot read them
 * that way: mono capitals are for a digest somebody compares character by
 * character, not for the words "up to five people".
 */

interface Part {
  id: string;
  title: string;
  /** Left out when the contract had nothing to say about it. */
  when?: boolean;
}

export async function Details({ hackathon }: { hackathon: HackathonDetail }) {
  const rules = hackathon.rules;

  /* What each place pays today rather than what the document froze. Read once
     here and handed to both the table and the sponsor panel below it: they were
     showing two different figures for the same prize, and the frozen one was on
     the table everybody reads. */
  const positions =
    rules === null ? [] : await cachedPositionsOf(hackathon.contract_id, rules);

  const parts: Part[] = [
    { id: "introduction", title: "Introduction", when: hackathon.description !== null },
    { id: "timeline", title: "Timeline", when: rules !== null },
    { id: "prizes", title: "Prizes", when: rules !== null && rules.tiers.length > 0 },
    { id: "judging", title: "Judging criteria", when: rules !== null },
    { id: "taking-part", title: "Taking part", when: rules !== null },
  ].filter((part) => part.when !== false);

  return (
    <Measure wide className="py-12">
      <div className="grid gap-10 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-14">
        <Outline parts={parts} />

        <div className="grid min-w-0 gap-8">
          {hackathon.description !== null && (
            <Part id="introduction" title="Introduction">
              {/* Held to a reading measure inside a wider box. A line of text
                  past about seventy five characters costs the reader the return
                  sweep, and no amount of screen makes that worth spending. */}
              <p className="max-w-[46rem] whitespace-pre-line text-[1.0625rem] leading-relaxed text-ink-soft">
                {hackathon.description}
              </p>
            </Part>
          )}

          {rules !== null && (
            <>
              <Part id="timeline" title="Timeline">
                <Timeline rules={rules} />
              </Part>

              {rules.tiers.length > 0 && (
                <Part id="prizes" title="Prizes">
                  <div className="grid gap-8">
                    <Prizes rules={rules} positions={positions} asset={hackathon.asset} />

                    {/* Under the table rather than beside it. A reader has to
                        see what the positions pay before being asked whether to
                        make one of them pay more. */}
                    {canSponsor(rules, hackathon.phase) && (
                      <Sponsor
                        contractId={hackathon.contract_id}
                        rules={rules}
                        phase={hackathon.phase}
                        positions={positions}
                        contributions={await cachedContributionsOf(hackathon.contract_id)}
                        backers={await backersOf(hackathon.contract_id)}
                        code={codeOf(hackathon.asset)}
                      />
                    )}
                  </div>
                </Part>
              )}

              <Part id="judging" title="Judging criteria">
                <Judging rules={rules} />
              </Part>

              <Part id="taking-part" title="Taking part">
                <TakingPart rules={rules} />
              </Part>
            </>
          )}

          {/* A press rather than a section. Five rows of fifty six characters
              set the tone of a page whose subject is a hackathon, and almost
              nobody reads them twice; taking them away would take the product's
              own claim with them. Behind a button they are the reader asking
              rather than the page telling. */}
          <OnChain
            proofHref={`/hackathons/${hackathon.slug}/proof`}
            held={[
              {
                label: "Rules digest",
                said: "Fingerprint of the rules frozen before registration opened.",
                value: hackathon.constitution_hash,
                missing: "The rules are not locked yet.",
              },
              {
                label: "Hackathon contract",
                said: "Runs the event and stores its rules, current phase and result.",
                value: hackathon.contract_id,
                kind: "contract",
              },
              {
                label: "Prize vault",
                said: "Holds the prize. Only the hackathon contract can pay it out.",
                value: hackathon.vault_id,
                kind: "contract",
                missing: "No vault is connected yet.",
              },
              {
                label: "Organizer",
                said: "Wallet authorized to manage this hackathon.",
                value: hackathon.organizer,
                kind: "account",
              },
              {
                label: "Prize token",
                said: "Asset used to fund and pay every prize.",
                value: hackathon.asset ?? hackathon.prize_asset,
                kind: "contract",
              },
            ]}
          />
        </div>
      </div>
    </Measure>
  );
}

/**
 * The contents, which is what turns a long page into a short one.
 *
 * Sticky under the tab bar, so it stays reachable however far down somebody
 * has read. Hidden on a narrow screen: stacked above the content it becomes a
 * list somebody scrolls past to reach the thing the list was pointing at.
 */
function Outline({ parts }: { parts: Part[] }) {
  return (
    <aside className="hidden lg:block">
      <div className="sticky top-32">
        <p className="label text-ink-faint">Outline</p>

        <nav className="mt-4 grid gap-1" aria-label="On this page">
          {parts.map((part) => (
            <a
              key={part.id}
              href={`#${part.id}`}
              className="-mx-2 rounded-xs px-2 py-1.5 text-[0.9375rem] text-ink-soft transition-colors duration-150 ease-settle hover:bg-paper-sunk hover:text-ink"
            >
              {part.title}
            </a>
          ))}
        </nav>
      </div>
    </aside>
  );
}

/**
 * One section, with its name sitting on its own top edge.
 *
 * The heading straddles the border rather than sitting inside it, which is the
 * shape a fieldset has had since forms were paper. It does one useful thing: a
 * reader scrolling fast sees where a section starts without the heading needing
 * to be large, so the page can carry six of them without shouting six times.
 *
 * `scroll-mt` is what makes the contents list land correctly. Without it an
 * anchor puts the heading under the sticky tab bar and the reader arrives at a
 * section whose name they cannot see.
 */
function Part({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="relative scroll-mt-32 border border-rule bg-paper px-6 pb-6 pt-9">
      <h2 className="absolute -top-3.5 left-5 bg-paper px-2 text-[1.4375rem]">{title}</h2>

      {children}
    </section>
  );
}

/**
 * The deadlines, one line each.
 *
 * Only the closing moment is shown. A window was printed as "opens → closes",
 * which is twice the text for one fact somebody acts on: what they have to be
 * done by. When it opened matters on the day it opens and never again.
 *
 * Set in the interface face rather than the chain's. Mono figures are for a
 * digest compared character by character; a date is read, not compared.
 */
function Timeline({ rules }: { rules: Rules }) {
  const windows = windowsOf(rules);

  return (
    <ul className="grid gap-0">
      {windows.map((span, at) => (
        <li
          key={span.label}
          className={`flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 ${
            at === windows.length - 1 ? "" : "border-b border-rule"
          }`}
        >
          <span
            className={`text-[1rem] ${
              span.standing === "now"
                ? "text-ink"
                : span.standing === "past"
                  ? "text-ink-faint"
                  : "text-ink"
            }`}
          >
            {span.label}
            {span.standing === "now" && <span className="ml-2.5 text-verified">·</span>}
          </span>

          <span
            className={`text-[1rem] ${
              span.standing === "past" ? "text-ink-faint" : "text-ink-soft"
            }`}
          >
            <When at={span.to ?? span.from} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A deadline in the reader's own clock.
 *
 * It was UTC, with a line under the table explaining so. UTC is right for a
 * digest and wrong for a person working out whether they can finish by Sunday
 * evening, and a footnote explaining a timezone is a footnote that exists
 * because the number above it was the wrong one.
 *
 * Hydration is suppressed because the server and the browser are in different
 * places, and the browser is the one that is right.
 */
function When({ at }: { at: number }) {
  return (
    <span suppressHydrationWarning>
      {new Date(at * 1_000).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })}
    </span>
  );
}

/**
 * What each place pays, per track.
 *
 * The table used to carry a pool total under it and a paragraph under that
 * about the vault. Both are true and neither is what somebody reads a prize
 * table for: they want to know what winning gets them. The pool is already the
 * headline figure in the rail at the top of the page, and how the vault works
 * is the whole of the how-it-works page.
 *
 * The figures come from the contract's `payable`, not from the frozen tiers.
 * They are the same number until somebody sponsors a place, and after that the
 * frozen one is wrong in the only direction that matters: it understates what a
 * winner is about to be paid. The old amount stays beside the new one, because
 * a prize that grew is worth seeing as having grown.
 */
function Prizes({
  rules,
  positions,
  asset,
}: {
  rules: Rules;
  /** What each place pays today, read from the contract. */
  positions: Position[];
  asset: string | null;
}) {
  /* Grouped under the category that pays them rather than repeating its name on
     every row. A track with three places said "in payments" three times. */
  const tracks = [...new Set(rules.tiers.map((tier) => tier.track))];

  return (
    <div className="grid gap-6">
      {tracks.map((track) => {
        const tiers = rules.tiers.filter((tier) => tier.track === track);

        return (
          <div key={track}>
            <h3 className="mb-1 text-[1rem] text-ink-soft">{titleOf(track)}</h3>

            <ul className="grid gap-0">
              {tiers.map((tier, at) => {
                const pays =
                  positions.find(
                    (one) => one.track === tier.track && one.rank === tier.rank,
                  )?.worth ?? tier.amount;

                return (
                  <li
                    key={tier.rank}
                    className={`flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 ${
                      at === tiers.length - 1 ? "" : "border-b border-rule"
                    }`}
                  >
                    <span className="flex items-baseline gap-2.5 text-[1rem] text-ink">
                      {/* A medal for the three places that have one. Hidden from
                          a screen reader: the word beside it already says which
                          place this is, and "first place medal, First" is the
                          same fact twice. */}
                      <span aria-hidden className="text-[1.125rem]">
                        {MEDALS[tier.rank] ?? ""}
                      </span>
                      {ordinal(tier.rank)}
                    </span>

                    <span className="flex items-baseline gap-2.5">
                      {/* Only when it moved. On the table every reader sees, a
                          prize that quietly grew looks like a table somebody
                          edited; saying what it was is what makes it a prize
                          somebody added to. */}
                      {pays > tier.amount && (
                        <span className="text-[0.8125rem] text-ink-faint">
                          was {units(tier.amount)}
                        </span>
                      )}

                      <Amount amount={pays} asset={asset} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Gold, silver and bronze. Fourth place onwards has no medal and gets none. */
const MEDALS: Record<number, string> = { 1: "\u{1F947}", 2: "\u{1F948}", 3: "\u{1F949}" };

/** One tier, in the asset it will actually be paid in. */
async function Amount({ amount, asset }: { amount: bigint; asset: string | null }) {
  const worth = await worthOf(asset, amount);
  const shown = prizeLabel(worth, amount);

  return (
    <span className="text-[1rem] text-ink">
      {shown.figure}{" "}
      <span className="inline-flex items-center gap-1.5 align-middle font-bold text-ink">
        <TokenMark code={shown.code} className="size-4" />
        {shown.code}
      </span>
    </span>
  );
}

/**
 * What a judge scores and how much each thing is worth.
 *
 * The weights are the whole of it. They were locked before anybody entered, so
 * a team can read this and know exactly what they are being measured against,
 * which is the difference between a rubric and a promise.
 */
function Judging({ rules }: { rules: Rules }) {
  return (
    <>
      {rules.tracks.map((track) => (
        <div key={track.id} className="mb-7 last:mb-0">
          {/* Named only when there is more than one. A heading over the single
              category every small event has is a heading that labels the whole
              section twice. */}
          {rules.tracks.length > 1 && (
            <h3 className="mb-2 text-[1rem] text-ink-soft">{titleOf(track.id)}</h3>
          )}

          <ul className="grid gap-0">
            {track.criteria.map((criterion, at) => (
              <li
                key={criterion.id}
                className={`flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 ${
                  at === track.criteria.length - 1 ? "" : "border-b border-rule"
                }`}
              >
                <span className="text-[1rem] text-ink">{titleOf(criterion.id)}</span>

                <span className="text-[1rem] text-ink-soft">
                  {percent(criterion.weightBps)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {/* Only when the crowd has a share. "Judges 100%" is the answer to a
          question nobody asked about an event with no community vote. */}
      {rules.communityBps > 0 && (
        <p className="mt-5 border-t border-rule pt-4 text-[0.9375rem] text-ink-soft">
          Judges decide {percent(rules.judgeBps)}, the crowd {percent(rules.communityBps)}.
        </p>
      )}
    </>
  );
}

/** Who can enter, in what shape, with what attached. */
function TakingPart({ rules }: { rules: Rules }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <Fact
        term="Team size"
        said={`Up to ${rules.maxTeamSize} ${rules.maxTeamSize === 1 ? "person" : "people"}`}
      />

      <Fact
        term="More than one team"
        said={rules.multiTeamAllowed ? "Allowed" : "One team each"}
      />

      <Fact term="A build must have" said={needed(rules)} />
    </dl>
  );
}

/** A named fact, set so the name is quiet and the answer is not. */
function Fact({ term, said }: { term: string; said: string }) {
  return (
    <div>
      <dt className="label text-ink-faint">{term}</dt>

      <dd className="mt-1.5 text-[1rem] font-semibold leading-snug text-ink">{said}</dd>
    </div>
  );
}

/** Basis points, as the percentage a person reads them as. */
function percent(bps: number): string {
  const share = (bps / WEIGHT_TOTAL_BPS) * 100;

  return `${Number.isInteger(share) ? share : share.toFixed(1)}%`;
}

/**
 * What an entry is incomplete without.
 *
 * Only the demanded fields. What an event merely offers is on the submission
 * form where a team can act on it; naming it here would turn the one line
 * saying what is compulsory into a list of everything that exists.
 */
function needed(rules: Rules): string {
  const parts = [
    ["a repository", rules.requires.repository],
    ["a demo video", rules.requires.demoVideo],
    ["a live site", rules.requires.liveUrl],
    ["a pitch deck", rules.requires.pitchDeck],
    ["a deployed contract", rules.requires.deployedContract],
  ]
    .filter(([, rule]) => rule === "required")
    .map(([said]) => said as string);

  return parts.length === 0 ? "A link, and nothing else is compulsory" : upper(parts.join(", "));
}

function upper(said: string): string {
  return said.charAt(0).toUpperCase() + said.slice(1);
}

/**
 * A payable position, said the way somebody would say it out loud.
 *
 * "First place" rather than "First" or "1st". This is the line a person reads
 * to work out what winning is worth, and the compact forms are for a badge
 * beside a result that is already labelled, not for the prize table itself.
 */
function ordinal(rank: number): string {
  const names = [
    "",
    "First place winner",
    "Second place winner",
    "Third place winner",
    "Fourth place winner",
    "Fifth place winner",
  ];

  return names[rank] ?? `Place ${rank} winner`;
}

/**
 * The prize token's ticker, or a neutral word when it is not one we offer.
 *
 * Shown beside every figure in the sponsorship panel, so an unknown asset gets
 * "units" rather than an empty string: a number with nothing after it reads as
 * a number somebody forgot to label.
 */
function codeOf(asset: string | null): string {
  return codeFor(asset) ?? "units";
}
