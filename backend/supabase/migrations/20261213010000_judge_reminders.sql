-- Reminders before judging closes ------------------------------------------------
--
-- The collection service reminds a judge who still has projects to score an
-- hour, half an hour and five minutes before judging closes. Each reminder is a
-- notification of its own kind, so the bell can tell "you were named a judge"
-- apart from "you are running out of time".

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
    'judge_assigned',
    'judge_reminder'
  ));

-- Sends one reminder to everybody behind these wallets.
--
-- Once per person, hackathon and heading: the heading names the time left, so
-- the hour, the half hour and the five minutes are three separate reminders,
-- and a round that runs twice inside the same stretch sends nothing the second
-- time. Callable by the service role only.
create function public.remind_judges(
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
  select distinct links.profile_id, 'judge_reminder', heading, left(detail, 500), link
  from public.wallet_links as links
  where links.address = any (addrs)
    and not exists (
      select 1 from public.notifications as sent
      where sent.recipient = links.profile_id
        and sent.kind = 'judge_reminder'
        and sent.href = link
        and sent.title = heading
    );
$$;

revoke execute on function public.remind_judges(text[], text, text, text) from public, anon, authenticated;
grant execute on function public.remind_judges(text[], text, text, text) to service_role;
