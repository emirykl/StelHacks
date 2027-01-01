-- What each judge gave, shared with the other judges ------------------------------
--
-- Scores never go on chain any more and are never published: judges choose the
-- winners and only those are announced. What a judge writes here is for the
-- bench, so they can see what each other thought.
--
-- No client role gets a grant. The site reads and writes it for the people the
-- frozen rules name as judges and for the organizer, after asking the chain.
create table public.judge_scores (
  contract_id public.contract_address not null
    references public.hackathons (contract_id) on delete cascade,
  team_id integer not null,
  judge public.stellar_address not null,
  -- { criterion symbol: tenths of a point, 0 to 1000 }
  scores jsonb not null,
  note text not null default '',
  updated_at timestamptz not null default now(),

  primary key (contract_id, team_id, judge),
  constraint judge_scores_shape check (jsonb_typeof(scores) = 'object'),
  constraint judge_scores_note_length check (char_length(note) <= 2000)
);

comment on table public.judge_scores is
  'What each judge gave each project. For the judges of that hackathon only, never public.';

alter table public.judge_scores enable row level security;

grant select, insert, update, delete on public.judge_scores to service_role;

-- Old scores stop being public ----------------------------------------------------
--
-- Hackathons that ran before this published every score. The placings stay
-- readable; the numbers behind them do not. New rows carry no numbers at all.
alter table public.results
  alter column final_score drop not null,
  alter column judge_average drop not null,
  alter column community drop not null,
  alter column decided_by drop not null;

revoke select on public.results from anon, authenticated;
grant select (contract_id, track, rank, team_id) on public.results to anon, authenticated;

revoke select on public.scores from anon, authenticated;

-- One note per person per thing that happened -------------------------------------
--
-- A list of winners waiting for an answer is announced the moment it is
-- proposed and looked at again every few minutes. `once` names the event, so
-- the second look finds the note already there and sends nothing.
alter table public.notifications add column once text;

create unique index notifications_once on public.notifications (recipient, once);

-- Writes the note for everybody behind these wallets who has not had it, and
-- answers with their addresses, so the letter goes to exactly the same people.
-- Service role only: it reads email addresses.
create function public.tell_once(
  addrs text[],
  event text,
  heading text,
  detail text,
  link text
)
returns table (email text)
language sql
security definer
set search_path = ''
as $$
  with told as (
    insert into public.notifications (recipient, kind, title, body, href, once)
    select distinct links.profile_id, 'judge_reminder', left(heading, 200), left(detail, 500), link, event
    from public.wallet_links as links
    where links.address = any (addrs)
    on conflict (recipient, once) do nothing
    returning recipient
  )
  select people.email::text
  from told
  join auth.users as people on people.id = told.recipient
  where people.email is not null;
$$;

revoke execute on function public.tell_once(text[], text, text, text, text) from public, anon, authenticated;
grant execute on function public.tell_once(text[], text, text, text, text) to service_role;
