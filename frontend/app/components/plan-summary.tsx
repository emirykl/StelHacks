import { feeBpsForPrize } from "../../lib/organizing";
import { FIELD_RULES, REQUIRED_FIELDS, typedJudges, writtenIn, type Plan } from "../../lib/plan";
import { totalPrize } from "../../lib/constitution";
import { momentIn, offsetOf } from "../../lib/time-zone";

/**
 * A whole hackathon as it was filled in, to be read rather than edited.
 *
 * Drawn for the reviewer who decides on it, for the applicant waiting to hear,
 * and above the button that creates it, so all three look at the same thing.
 */
export function PlanSummary({ plan, dates = true }: { plan: Plan; /** Left out where they can be changed. */ dates?: boolean }) {
  const total = totalPrize(plan.tracks);
  const fee = (total * BigInt(feeBpsForPrize(total))) / BigInt(10_000);
  const tags = plan.tags.split(",").map((tag) => tag.trim().replace(/^#+/, "")).filter((tag) => tag.length > 0);

  return (
    <div className="grid grid-cols-1 gap-4">
      <Card title="Basics">
        {plan.banner.length > 0 && (
          <img src={plan.banner} alt="" className="mb-5 aspect-[4/1] w-full rounded-[0.75rem] object-cover" />
        )}

        <div className="flex items-center gap-4">
          {plan.logo.length > 0 && (
            <img src={plan.logo} alt="" className="size-14 shrink-0 rounded-[0.75rem] object-cover ring-1 ring-rule-neutral" />
          )}
          <div className="min-w-0">
            <p className="text-[1.25rem] font-bold break-words text-ink">{plan.name}</p>
            {plan.tagline.length > 0 && <p className="text-[1rem] break-words text-ink-soft">{plan.tagline}</p>}
          </div>
        </div>

        {plan.description.length > 0 && (
          <p className="mt-4 max-w-[46rem] text-[1rem] leading-relaxed break-words whitespace-pre-line text-ink">{plan.description}</p>
        )}

        <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
          {plan.location.length > 0 && <Fact name="Location">{plan.location}</Fact>}
          {tags.length > 0 && <Fact name="Tags">{tags.map((tag) => `#${tag}`).join(" ")}</Fact>}
        </dl>
      </Card>

      {plan.tracks.map((track, index) => (
        <Card key={index} title={track.id.length > 0 ? track.id : `Track ${index + 1}`}>
          <div className="divide-y divide-rule-neutral">
            {writtenIn(track).map((criterion, at) => (
              <div key={at} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[14rem_4rem_minmax(0,1fr)]">
                <span className="font-semibold break-words text-ink">{criterion.id}</span>
                <span className="tabular text-right text-ink sm:text-left">{criterion.weightBps / 100}</span>
                <span className="col-span-2 break-words text-ink-soft sm:col-span-1">{criterion.description}</span>
              </div>
            ))}
          </div>

          <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
            {track.prizes.map((prize) => (
              <Fact key={prize.rank} name={`${ordinal(prize.rank)} prize`}>
                <span className="tabular">${Number(prize.amount).toLocaleString("en-US")}</span>
              </Fact>
            ))}
          </dl>
        </Card>
      ))}

      <Card title="Money">
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          <Fact name="Prizes">{figure(total)}</Fact>
          <Fact name="Platform fee">{fee === BigInt(0) ? "Free" : figure(fee)}</Fact>
          <Fact name="Deposit">{figure(total + fee)}</Fact>
        </dl>
      </Card>

      {dates && (
        <Card title={`Dates (${offsetOf(plan.zone, momentIn(plan.dates.opens, plan.zone))}, ${plan.zone.replace(/_/g, " ")})`}>
          <dl className="flex flex-wrap gap-x-10 gap-y-3">
            <Fact name="Hackathon starts">{clock(plan.dates.opens)}</Fact>
            <Fact name="Registration closes">{clock(plan.dates.registrationCloses)}</Fact>
            <Fact name="Submissions close">{clock(plan.dates.submissionCloses)}</Fact>
            <Fact name="Judging ends, winners are paid">{clock(plan.dates.judgingCloses)}</Fact>
          </dl>
        </Card>
      )}

      <Card title="Judges and rules">
        <dl className="grid gap-y-3">
          <Fact name="Judge wallets">
            {typedJudges(plan.judges).map((judge) => (
              <span key={judge} className="tabular block text-[0.9375rem] break-all">{judge}</span>
            ))}
          </Fact>

          <div className="flex flex-wrap gap-x-10 gap-y-3">
            <Fact name="Who can join">{plan.openRegistration ? "Anyone" : "People the organizer approves"}</Fact>
            <Fact name="Who can see the projects">
              {["Everyone", "Participants", "Only organizers and judges"][plan.visibility]}
            </Fact>
            <Fact name="Sponsors can add prize money">
              {{ money: "Yes", categories: "Yes, and their own tracks", closed: "No" }[plan.sponsorship]}
            </Fact>
          </div>

          <div className="flex flex-wrap gap-x-10 gap-y-3">
            {REQUIRED_FIELDS.map(({ field, label }) => (
              <Fact key={field} name={label}>
                {FIELD_RULES.find((rule) => rule.value === plan.requires[field])?.label}
              </Fact>
            ))}
          </div>
        </dl>
      </Card>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-[1.25rem] bg-paper-deep p-6 ring-1 ring-rule-neutral">
      <h3 className="mb-4 text-[1.0625rem] font-bold break-words text-ink">{title}</h3>
      {children}
    </section>
  );
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.8125rem] font-semibold text-ink-soft">{name}</dt>
      <dd className="mt-0.5 text-[1rem] break-words text-ink">{children}</dd>
    </div>
  );
}

function ordinal(rank: number): string {
  return ["1st", "2nd", "3rd"][rank - 1] ?? `${rank}th`;
}

function figure(units: bigint): string {
  return `${(Number(units) / 10_000_000).toLocaleString("en-US", { maximumFractionDigits: 2 })} USDC`;
}

/** The clock as it was typed, on the zone the card's title names. */
function clock(local: string): string {
  const day = new Date(`${local}:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return `${day}, ${local.slice(11)}`;
}
