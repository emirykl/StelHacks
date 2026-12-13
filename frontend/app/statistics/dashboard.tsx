"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { countryName, flagOf } from "../../lib/countries";
import { units } from "../../lib/money";
import { TokenMark } from "../components/token";
import { ORGANIZER_SCOPE, organizerScope, spacedLabels, type Statistics } from "../../lib/statistics";
import { useWallet } from "../components/wallet-context";
import styles from "./statistics.module.css";

const number = (value: number) => value.toLocaleString("en-US");
const date = (value: string) => new Date(value).toLocaleDateString("en-US", {
  month: "short", day: "numeric", timeZone: "UTC",
});

export function Dashboard({ data, organizer }: { data: Statistics; organizer: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  /* One hackathon chosen: only what belongs to that event. A count of
     hackathons that is always 1, and site wide user totals that do not change
     with the choice, read as if they were about it. */
  const mineScope = data.scope.startsWith(ORGANIZER_SCOPE);
  const single = !["all", "current", "past"].includes(data.scope) && !mineScope;
  /* The connected wallet is a fact about the browser, so the personal view is
     offered here rather than rendered on the server, and only to a wallet the
     chain recorded as running something. */
  const { wallet } = useWallet();
  const address = wallet?.address ?? null;
  const mine = address === null || !organizer ? [] : data.events.filter((event) => event.organizer === address);
  const others = data.events.filter((event) => !mine.includes(event));
  const tabs: [string, string][] = [["current", "Current"], ["all", "All hackathons"], ["past", "Past"]];
  if (mine.length) tabs.push([organizerScope(address!), "My hackathons"]);
  /* Site wide user counts say nothing about one organizer's events, so the
     personal view drops them the way a single event does. */
  const scoped = single || mineScope;

  return (
    <div className={styles.dashboard} aria-busy={pending}>
      <header className={styles.heading}>
        <h1>Statistics</h1>
        <div className={styles.toolbar}>
          <nav className={styles.tabs} aria-label="Statistics period">
            {tabs.map(([value, label]) => (
              <Link key={value} href={`/statistics?event=${encodeURIComponent(value)}`} aria-current={data.scope === value ? "page" : undefined}>
                {label}
              </Link>
            ))}
          </nav>
          <label className={styles.selectLabel}>
            <span className="sr-only">Choose a hackathon</span>
            <select
              value={single ? data.scope : mineScope && address !== null ? organizerScope(address) : ""}
              onChange={(event) => {
                if (event.target.value) startTransition(() => router.push(`/statistics?event=${encodeURIComponent(event.target.value)}`));
              }}
            >
              <option value="" disabled>Select hackathon</option>
              {mine.length ? <>
                <optgroup label="My hackathons">
                  <option value={organizerScope(address!)}>All my hackathons</option>
                  {mine.map(eventOption)}
                </optgroup>
                {others.length > 0 && <optgroup label="Other hackathons">{others.map(eventOption)}</optgroup>}
              </> : data.events.map(eventOption)}
            </select>
          </label>
        </div>
      </header>

      <div className={`${styles.metrics} ${single ? styles.five : mineScope ? styles.six : ""}`}>
        {!single && <Metric label="Hackathons" value={number(data.selected)} icon="trophy" title={data.label} />}
        <Metric label="Hackers" value={number(data.hackers)} icon="users" title={`${data.label} · Unique wallets approved to take part`} />
        <Metric label="Projects" value={number(data.projects)} icon="code" title={`${data.label} · Projects submitted`} />
        <Metric label="Prize money paid" value={prizeFigure(data)} icon="coin" title={`${data.label} · ${data.paidAssets.length ? data.paidAssets.map((asset) => `${units(BigInt(asset.amount))} ${asset.code}`).join(" + ") : "Nothing paid yet"}`} />
        {!scoped && <Metric label="Total users" value={number(data.totalUsers)} icon="users" title="All StelHacks profiles" />}
        {!scoped && <Metric label="New users (30 days)" value={number(data.newUsers)} icon="new" title="Profiles created in the past 30 days" />}
        <Metric label="Countries" value={number(data.countryCount)} icon="globe" title={`${data.label} · Countries hackers shared on their profile`} />
        <Metric label="On-chain transactions" value={number(data.transactions)} icon="chain" title={`${data.label} · Ledgers in which a hackathon contract recorded something on Stellar`} />
      </div>

      <div className={styles.grid}>
        <Panel title="Hackers joining over time" detail={`${data.label} · Cumulative approvals · UTC`}>
          <Timeline points={data.timeline} missingDates={data.missingDate > 0} />
        </Panel>
        <Panel title="Hackers by country" detail={`${data.label} · ${data.missingCountry} without a shared country`}>
          <Countries countries={data.countries} />
        </Panel>
        {!single && (
          <section className={`${styles.panel} ${styles.wide}`}>
            <h2>Hackathons <span className={styles.count}>{number(data.breakdown.length)}</span></h2>
            <Breakdown rows={data.breakdown} />
          </section>
        )}
      </div>
    </div>
  );
}

function eventOption(event: Statistics["events"][number]) {
  return (
    <option key={event.contract_id} value={event.contract_id}>
      {event.name}{event.phase === 8 || event.phase === 9 ? " · Past" : ""}
    </option>
  );
}

/**
 * The prize money as one dollar figure, or each token's own amount when a
 * lumen quote was not available to add them with.
 */
function prizeFigure(data: Statistics): string {
  if (!data.paidAssets.length) return "$0";
  if (data.paidDollars !== null) {
    return `$${data.paidDollars.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  }
  return data.paidAssets.map((asset) => `${units(BigInt(asset.amount))} ${asset.code}`).join(" + ");
}

function Metric({ label, value, icon, title }: { label: string; value: string; icon: string; title: string }) {
  return (
    <section className={styles.metric} title={title}>
      <div><h2>{label}</h2><MetricIcon name={icon} /></div>
      <p className={styles.value}>{value}</p>
    </section>
  );
}

function MetricIcon({ name }: { name: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === "globe" ? <>
        <circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18M5 6.5h14M5 17.5h14" />
      </> : name === "trophy" ? <>
        <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 6H5a3 3 0 0 0 3 4m8-4h3a3 3 0 0 1-3 4M12 13v4m-4 3h8m-6-3h4" />
      </> : name === "code" ? <>
        <path d="m8 8-4 4 4 4m8-8 4 4-4 4M14 5l-4 14" />
      </> : name === "coin" ? <>
        <circle cx="12" cy="12" r="9" /><path d="M14.5 9.5c-.4-.9-1.4-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.1 0-2.1-.6-2.5-1.5M12 6.5V8m0 8v1.5" />
      </> : name === "chain" ? <>
        <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
      </> : <>
        <circle cx="9" cy="8" r="3" /><path d="M3 21v-2a6 6 0 0 1 12 0v2" />
        {name === "new" ? <path d="M19 7v6m-3-3h6" /> : <path d="M16 5a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 4v2" />}
      </>}
    </svg>
  );
}

function Panel({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return <section className={styles.panel}><h2 title={detail}>{title}</h2>{children}</section>;
}

function Empty({ text = "No data yet" }: { text?: string }) {
  return <div className={styles.empty}>{text}</div>;
}

function Timeline({ points, missingDates }: { points: Statistics["timeline"]; missingDates: boolean }) {
  const [hovered, setHovered] = useState<number | null>(null);
  if (!points.length) return <Empty text={missingDates ? "Dates unavailable" : "No registrations yet"} />;
  const max = Math.max(points[points.length - 1].total, 1);
  const start = Date.parse(points[0].date);
  const span = Math.max(Date.parse(points[points.length - 1].date) - start, 86_400_000);
  const x = (i: number) => 48 + (Date.parse(points[i].date) - start) / span * 544;
  const y = (i: number) => 264 - points[i].total / max * 224;
  const path = points.map((_, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(i)}`).join(" ");
  const ticks = [...new Set([0, .25, .5, .75, 1].map((fraction) => Math.round(max * fraction)))];
  const active = hovered === null ? null : points[hovered];

  return (
    <div className={styles.timeline}>
      {active && <div className={styles.tooltip}>{date(active.date)} · {number(active.total)}</div>}
      <svg viewBox="0 0 620 310" role="img" aria-label={`Cumulative registrations: ${number(max)} through ${date(points[points.length - 1].date)}`}>
        {ticks.map((value) => <g key={value}>
          <line x1="48" x2="592" y1={264 - value / max * 224} y2={264 - value / max * 224} className={styles.gridline} />
          <text x="36" y={268 - value / max * 224} textAnchor="end" className={styles.axis}>{number(value)}</text>
        </g>)}
        <path d={path} fill="none" stroke="#18a84b" strokeWidth="3" strokeLinejoin="round" />
        {points.map((point, i) => (
          <circle key={point.date} cx={x(i)} cy={y(i)} r={hovered === i || points.length === 1 ? 5 : 3}
            fill="#18a84b" tabIndex={0}
            onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(i)} onBlur={() => setHovered(null)}
            aria-label={`${point.date}: ${point.total} registrations`}
          ><title>{`${point.date}: ${number(point.total)} total, ${number(point.count)} new`}</title></circle>
        ))}
        {spacedLabels(points.map((_, i) => x(i)), 80).map((i) => (
          <text key={points[i].date} x={x(i)} y="294" textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} className={styles.axis}>
            {date(points[i].date)}
          </text>
        ))}
      </svg>
      <table className="sr-only">
        <caption>Approved registrations by date (UTC)</caption>
        <thead><tr><th>Date</th><th>New</th><th>Total</th></tr></thead>
        <tbody>{points.map((p) => <tr key={p.date}><td>{p.date}</td><td>{p.count}</td><td>{p.total}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** How many cards the gallery opens with before "Show more". */
const FIRST_PAGE = 9;

/**
 * Each hackathon in the selection, with what it drew and what it paid, as a
 * gallery rather than a table. A table of a hundred rows is a page somebody
 * scrolls past; cards with the banner on them are a page somebody recognises
 * their event in. The rest wait behind "Show more".
 */
function Breakdown({ rows }: { rows: Statistics["breakdown"] }) {
  const [shown, setShown] = useState(FIRST_PAGE);

  if (!rows.length) return <Empty text="No hackathons here yet" />;

  return (
    <>
      <ul className={styles.gallery}>
        {rows.slice(0, shown).map((row) => (
          <li key={row.contractId}>
            <Link href={`/hackathons/${row.slug}`} className={styles.card}>
              <div className={styles.banner}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {row.bannerUrl ? <img src={row.bannerUrl} alt="" /> : <div className="hatch size-full" aria-hidden />}
                {row.finished && <span className={styles.past}>Past</span>}
              </div>
              <div className={styles.cardBody}>
                <span className={styles.logo}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {row.logoUrl ? <img src={row.logoUrl} alt="" /> : <span>{row.name.slice(0, 1)}</span>}
                </span>
                <h3>{row.name}</h3>
                <dl className={styles.facts}>
                  <div><dt>Hackers</dt><dd>{number(row.hackers)}</dd></div>
                  <div><dt>Projects</dt><dd>{number(row.projects)}</dd></div>
                  <div>
                    <dt>Prize paid</dt>
                    <dd>
                      {row.paid.length
                        ? row.paid.map((one) => (
                          <span key={one.code} className={styles.paid}>
                            <TokenMark code={one.code} className={styles.paidIcon} />
                            {units(BigInt(one.amount))} {one.code}
                          </span>
                        ))
                        : <span className={styles.muted}>—</span>}
                    </dd>
                  </div>
                </dl>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {shown < rows.length && (
        <div className={styles.more}>
          <button type="button" onClick={() => setShown((count) => count + FIRST_PAGE)}>
            Show more · {rows.length - shown} left
          </button>
        </div>
      )}
    </>
  );
}

function Countries({ countries }: { countries: Statistics["countries"] }) {
  if (!countries.length) return <Empty text="No country data yet" />;
  const max = countries[0].count;
  return (
    <div className={styles.countryChart}>
      <ol className={styles.countries}>
        {countries.map(({ code, count }) => (
          <li key={code}>
            {/* The flag before the name, drawn from the code itself rather than
                fetched: two regional indicator letters are the country's flag
                on every platform that has one, and nothing is downloaded. A
                runtime without the glyphs shows the two letters, which is the
                code the profile actually stores. */}
            <span className={styles.country} title={countryName(code)}>
              <span aria-hidden>{flagOf(code)}</span> {countryName(code)}
            </span>
            <div className={styles.barTrack}><div style={{ width: `${count / max * 100}%` }} /></div>
            <strong>{number(count)}</strong>
          </li>
        ))}
      </ol>
      <div className={styles.countryAxis} aria-hidden="true"><span>0</span><span>{number(max)}</span></div>
    </div>
  );
}
