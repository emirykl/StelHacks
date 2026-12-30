import { notFound } from "next/navigation";

import { ButtonLink, Measure } from "../../components/primitives";
import Link from "next/link";

import { Mark, type Where } from "../../components/marks";
import { ApplicationProgress } from "../../components/organizer-apply";
import { ownApplication } from "../../../lib/organizing";
import { currentUser, serverClient } from "../../../lib/supabase/server";
import { nameOf, profileNamed, type Profile } from "../../../lib/profile";
import { flagOf, placeOf } from "../../../lib/countries";
import { recordOf, type Entered, type Placing } from "../../../lib/record";
import { judgeBadgesOf, type JudgeBadge } from "../../../lib/judge-badges";
import { HackathonTabs } from "./hackathon-tabs";
import { codeOf } from "../../../lib/money";
import { amountOf } from "../../../lib/prizes";
import { titleOf } from "../../../lib/words";

/**
 * Somebody, at an address you can send to a person.
 *
 * The settings page and this one hold the same seven fields and are not the
 * same page, which is the distinction that was missing while there was only
 * one. Settings is a form: labelled boxes, one save, and every field editable
 * whether or not it has anything in it. This is the read: cards, only what has
 * been filled in, and nothing on it to press by accident.
 *
 * It is public and takes the anonymous key, because a profile behind a session
 * is a profile nobody can link to. What is on it is only ever what somebody
 * chose to put there.
 *
 * The links are marks under the name rather than a card of labelled rows. A row
 * reading "GitHub — ada" spends a line saying what the logo already says, and
 * three of them made a panel out of three links. As marks they are one gesture
 * wide and they are where somebody looks for them.
 *
 * The one thing here nobody typed is the record underneath: the hackathons
 * this person entered and where they placed, read through the wallets they
 * proved are theirs. It is public like the rest, because it is the chain's
 * record and anybody could read it there.
 */

export const dynamic = "force-dynamic";

export default async function PublicProfile({
  params,
  searchParams,
}: PageProps<"/u/[username]">) {
  const { username } = await params;
  const asked = (await searchParams)["show"];

  /* Lower cased before the lookup. `citext` would match either way, but a link
     somebody typed with a capital in it should reach the same page rather than
     a different one that happens to work. */
  const profile = await profileNamed(decodeURIComponent(username).toLowerCase());

  if (profile === null) {
    notFound();
  }

  const me = await currentUser();
  const mine = me !== null && me.id === profile.id;

  const [record, badges, application] = await Promise.all([
    recordOf(profile.id),
    judgeBadgesOf(profile.id),
    /* Asked for only on somebody's own page, with their own session. */
    mine
      ? serverClient().then((db) => (db === null ? null : ownApplication(db, profile.id)))
      : null,
  ]);

  /* Joined and organized are two different records and read as two lists.
     Which one opens first follows the address, so either can be sent to
     somebody; switching after that happens in place. When only one of them
     has anything in it, that is the one shown first. */
  const show: "joined" | "organized" =
    asked === "organized" || (asked !== "joined" && record.entered.length === 0 && record.created.length > 0)
      ? "organized"
      : "joined";

  const name = nameOf(profile, null);
  const place = placeOf(profile.country, profile.city);

  return (
    <main className="flex-1">
      <section className="border-b border-rule">
        <Measure wide className="py-12 sm:py-16">
          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-5">
              <Portrait src={profile.avatarUrl} name={name} />

              <div className="min-w-0">
                <h1 className="text-[clamp(1.75rem,3.4vw,2.5rem)]">{name}</h1>

                <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[1rem] text-ink-soft">
                  <span>@{profile.username}</span>

                  {place !== null && (
                    <>
                      <span aria-hidden className="text-ink-faint">
                        ·
                      </span>

                      {/* The flag stands in for the pin when there is a
                          country, because it says the same thing and says which
                          country as well. A profile that shared only a city
                          keeps the pin: there is no flag to draw, and the line
                          would otherwise start with a bare word. */}
                      <span className="inline-flex items-center gap-1.5">
                        {profile.country === null ? (
                          <Pin />
                        ) : (
                          <span aria-hidden className="text-[1.125rem] leading-none">
                            {flagOf(profile.country)}
                          </span>
                        )}
                        {place}
                      </span>
                    </>
                  )}
                </p>

                {profile.bio !== null && (
                  <p className="mt-5 max-w-[36rem] text-[1.125rem] leading-relaxed text-ink-soft">
                    {profile.bio}
                  </p>
                )}

                <Elsewhere profile={profile} />

                <Badges badges={badges} />
              </div>
            </div>

            {/* Only on your own. A button to edit somebody else's profile is a
                button that exists to be refused. */}
            {mine && (
              <ButtonLink href="/account" intent="quiet">
                Edit profile
              </ButtonLink>
            )}
          </div>
        </Measure>
      </section>

      <Measure wide className="py-14">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <section>
            {application !== null && <ApplicationProgress application={application} />}

            <HackathonTabs
              initial={show}
              counts={{ joined: record.entered.length, organized: record.created.length }}
              joined={<HackathonList entries={record.entered} which="joined" mine={mine} />}
              organized={<HackathonList entries={record.created} which="organized" mine={mine} />}
            />
          </section>

          <aside className="rounded-[1.25rem] bg-paper ring-1 ring-rule lg:sticky lg:top-24">
            <h2 className="border-b border-rule px-6 py-4 text-[1.125rem]">Achievements</h2>

            {record.placings.length === 0 ? (
              <p className="px-6 py-5 text-[0.9375rem] leading-relaxed text-ink-soft">
                Placings appear here once a hackathon announces its results.
              </p>
            ) : (
              <ul className="divide-y divide-rule">
                {record.placings.map((placing) => (
                  <li key={`${placing.contractId}:${placing.track}`}>
                    <Achievement placing={placing} />
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      </Measure>
    </main>
  );
}

/**
 * The hackathons this person was named to judge, one badge each.
 *
 * Earned rather than chosen: the organizer named the wallet in rules frozen
 * before anybody entered, so the badge is the chain's record, not a line
 * somebody typed into their bio.
 */
function Badges({ badges }: { badges: JudgeBadge[] }) {
  if (badges.length === 0) {
    return null;
  }

  return (
    <ul className="mt-6 flex flex-wrap gap-2.5">
      {badges.map((badge) => (
        <li key={badge.contractId}>
          <Link
            href={`/hackathons/${badge.slug}`}
            title={`Named a judge of ${badge.name} in its locked rules`}
            className="group inline-flex h-10 items-center gap-2.5 rounded-full bg-ink py-1 pl-1 pr-4 text-paper shadow-[0_1px_2px_rgb(0_0_0/0.12),0_6px_16px_-8px_rgb(0_0_0/0.45)] ring-1 ring-inset ring-signal/35 transition-[transform,box-shadow] duration-200 ease-settle hover:-translate-y-px hover:ring-signal/70"
          >
            <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-paper/10 ring-1 ring-signal/50">
              {badge.logoUrl === null ? (
                <Gavel />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={badge.logoUrl} alt="" className="size-full object-cover" />
              )}
            </span>

            <span className="max-w-[16rem] truncate text-[0.875rem] font-semibold tracking-[-0.005em]">
              {badge.name}
            </span>

            <span className="label rounded-full bg-signal px-2 py-0.5 text-[0.6875rem] font-bold tracking-[0.08em] text-signal-ink">
              JUDGE
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Gavel() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-4 text-signal" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M9.5 2.5l4 4M7.5 4.5l4 4M8.5 3.5l-4 4 2 2 4-4M5.5 9.5L2 13" strokeLinecap="round" />
    </svg>
  );
}

/** One of the two lists, or what to say when it is empty. */
function HackathonList({
  entries,
  which,
  mine,
}: {
  entries: Entered[];
  which: "joined" | "organized";
  mine: boolean;
}) {
  if (entries.length === 0) {
    return (
      <p className="mt-5 text-[0.9375rem] leading-relaxed text-ink-soft">
        {which === "organized" ? (
          mine ? (
            <>
              You have not organized a hackathon yet.{" "}
              <Link href="/organize" className="text-ink underline underline-offset-4">
                Run a hackathon
              </Link>
              .
            </>
          ) : (
            "No hackathons organized yet."
          )
        ) : mine ? (
          <>
            You have not entered a hackathon yet.{" "}
            <Link href="/hackathons" className="text-ink underline underline-offset-4">
              Browse hackathons
            </Link>
            .
          </>
        ) : (
          "No hackathons yet."
        )}
      </p>
    );
  }

  return (
    <ul className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {entries.map((entry) => (
        <li key={entry.contractId}>
          <EnteredCard entry={entry} />
        </li>
      ))}
    </ul>
  );
}

/**
 * One hackathon somebody entered, as a small card: the banner, the logo over
 * its edge, the name, and when it ran.
 */
function EnteredCard({ entry }: { entry: Entered }) {
  return (
    <Link
      href={`/hackathons/${entry.slug}`}
      className="group block overflow-hidden rounded-[1rem] bg-paper ring-1 ring-rule transition-shadow duration-150 ease-settle hover:ring-ink/40"
    >
      <div className="aspect-[4/1] bg-paper-sunk">
        {entry.bannerUrl !== null && (
          <img src={entry.bannerUrl} alt="" className="size-full object-cover" />
        )}
      </div>

      <div className="relative px-4 pb-4 pt-7">
        <span className="absolute -top-6 left-4 grid size-12 place-items-center overflow-hidden rounded-[0.625rem] bg-paper ring-1 ring-rule">
          {entry.logoUrl !== null && (
            <img src={entry.logoUrl} alt="" className="size-full object-cover" />
          )}
        </span>

        <p className="truncate text-[1.0625rem] font-semibold text-ink">{entry.name}</p>

        <p className="mt-1 text-[0.875rem] text-ink-soft">{dates(entry.startsAt, entry.endsAt)}</p>
      </div>
    </Link>
  );
}

/** A placing: which hackathon, which track, and where they finished out of how many. */
function Achievement({ placing }: { placing: Placing }) {
  const podium = placing.rank <= 3;

  return (
    <Link
      href={`/hackathons/${placing.slug}?tab=results`}
      className="flex items-center gap-4 px-6 py-4 transition-colors duration-150 ease-settle hover:bg-paper-sunk"
    >
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-full text-[0.9375rem] font-bold tabular ${
          placing.rank === 1
            ? "bg-[#f5c542] text-ink"
            : placing.rank === 2
              ? "bg-[#d4d4d8] text-ink"
              : placing.rank === 3
                ? "bg-[#d99a6c] text-ink"
                : "bg-paper-sunk text-ink-soft ring-1 ring-inset ring-rule"
        }`}
      >
        {ordinal(placing.rank)}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[1rem] font-semibold text-ink">{placing.name}</span>

        <span className="block truncate text-[0.875rem] text-ink-soft">
          {podium ? `${ordinal(placing.rank)} place` : `${ordinal(placing.rank)} of ${placing.of}`} ·{" "}
          {titleOf(placing.track)}
          {placing.paid !== null && ` · ${amountOf(placing.paid)} ${codeOf(placing.asset)}`}
        </span>
      </span>
    </Link>
  );
}

function ordinal(n: number): string {
  const tens = n % 100;
  const suffix =
    tens >= 11 && tens <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";

  return `${n}${suffix}`;
}

function dates(start: number | null, end: number | null): string {
  const day = (seconds: number) =>
    new Date(seconds * 1000).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });

  if (start !== null && end !== null) {
    return day(start) === day(end) ? day(start) : `${day(start)} – ${day(end)}`;
  }

  return start !== null ? day(start) : end !== null ? day(end) : "Dates not available";
}

function Portrait({ src, name }: { src: string | null; name: string }) {
  if (src !== null) {
    return (
      <img
        src={src}
        alt=""
        width={96}
        height={96}
        className="size-20 shrink-0 rounded-full object-cover ring-1 ring-rule sm:size-24"
      />
    );
  }

  return (
    <span
      aria-hidden
      className="grid size-20 shrink-0 place-items-center rounded-full bg-ink text-[1.75rem] font-semibold text-signal sm:size-24 sm:text-[2rem]"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * Where else this person is, as marks.
 *
 * The mark and nothing beside it. Everybody who would follow one of these
 * already knows the logo, and the handle they would read next to it is on the
 * page it opens. Absent entirely when there are none, because a row of greyed
 * out logos is an interface advertising what somebody has not done.
 */
function Elsewhere({ profile }: { profile: Profile }) {
  const links: { key: Where; title: string; href: string }[] = [
    profile.github === null
      ? null
      : {
          key: "github" as const,
          title: `GitHub, ${profile.github}`,
          href: `https://github.com/${profile.github}`,
        },
    profile.x === null
      ? null
      : {
          key: "x" as const,
          title: `X, @${profile.x}`,
          href: `https://x.com/${profile.x}`,
        },
    profile.linkedin === null
      ? null
      : { key: "linkedin" as const, title: "LinkedIn", href: profile.linkedin },
  ].filter((one) => one !== null);

  if (links.length === 0) {
    return null;
  }

  return (
    /* Pulled left by exactly the padding inside the first target, so the marks
       start on the same vertical as the name and the bio above them rather than
       one hit area in from it. The row is the only thing on this page that is
       centred inside a box, and without this it was the only thing out of
       line. */
    <ul className="-ml-[0.5625rem] mt-5 flex flex-wrap items-center">
      {links.map((link) => (
        <li key={link.key}>
          <a
            href={link.href}
            target="_blank"
            rel="me noreferrer"
            /* The name is on the link rather than in it, so somebody reading
               with their ears is told which account they are about to open
               rather than hearing "link" three times. */
            aria-label={link.title}
            title={link.title}
            className="grid size-9 place-items-center rounded-full transition-colors duration-150 ease-settle hover:bg-paper-sunk"
          >
            {/* One size for all three. They are drawn on different grids and at
                their published proportions X reads as the small one, so the box
                spaces them evenly and the glyph is matched by eye rather than
                by number. */}
            <Mark where={link.key} className="size-[1.125rem]" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Where somebody is, drawn rather than spelled out in front of the place. */
function Pin() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      className="size-4 shrink-0 text-ink-faint"
    >
      <path d="M8 14.5s5-4.2 5-7.7a5 5 0 0 0-10 0c0 3.5 5 7.7 5 7.7Z" strokeLinejoin="round" />
      <circle cx="8" cy="6.6" r="1.9" />
    </svg>
  );
}
