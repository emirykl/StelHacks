-- Tell a judge they were named, with the hackathon and the judging window.
--
-- The judge list lives only in the hackathon's frozen constitution on chain,
-- so no table here can trigger this. The web server reads the list and calls
-- this function: when the hackathon's page is first written, and whenever a
-- judge's wallet asks which events it judges. It runs more than once for the
-- same judge on purpose and writes each note once, so a judge who links their
-- wallet after the event was created is still told.
--
-- Callable by the service role only. The server checks the list against the
-- chain before calling.

alter table public.notifications
  drop constraint notifications_kind,
  add constraint notifications_kind check (kind in (
    'application_received',
    'application_approved',
    'application_rejected',
    'team_invite',
    'team_invite_answered',
    'team_request',
    'team_request_accepted',
    'judge_assigned'
  ));

create function public.notify_judges(
  addrs text[],
  heading text,
  detail text,
  link text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (recipient, kind, title, body, href)
  select distinct links.profile_id, 'judge_assigned', heading, left(detail, 500), link
  from public.wallet_links as links
  where links.address = any (addrs)
    and not exists (
      select 1 from public.notifications as sent
      where sent.recipient = links.profile_id
        and sent.kind = 'judge_assigned'
        and sent.href = link
    );
$$;

revoke execute on function public.notify_judges(text[], text, text, text) from public, anon, authenticated;
grant execute on function public.notify_judges(text[], text, text, text) to service_role;
