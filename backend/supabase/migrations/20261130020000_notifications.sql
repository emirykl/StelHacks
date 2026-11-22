-- Notes for one person about something that happened to them.
--
-- Written by triggers on the tables where those things happen, never by a
-- client. A note a browser could write is a note anybody could send to anybody,
-- and the bell would become a way to put words in the product's mouth. The
-- triggers run with definer rights, so they can look up who an address belongs
-- to and who reviews applications without handing either list to the reader.
--
-- The text is stored rather than rendered from the kind at read time. A note is
-- a record of what was said when it happened: a hackathon renamed later should
-- not rewrite the invitation somebody already received.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  -- Where pressing it goes. A path inside the product, never a full URL.
  href text,
  created_at timestamptz not null default now(),
  read_at timestamptz,

  constraint notifications_kind check (kind in (
    'application_received',
    'application_approved',
    'application_rejected',
    'team_invite',
    'team_invite_answered',
    'team_request',
    'team_request_accepted'
  )),
  constraint notifications_title_length check (char_length(title) between 1 and 200),
  constraint notifications_body_length check (body is null or char_length(body) <= 500),
  constraint notifications_href_shape check (href is null or href ~ '^/')
);

comment on table public.notifications is
  'In-app notes for one person. Written only by triggers; the reader can mark their own as read.';

create index notifications_by_recipient on public.notifications (recipient, created_at desc);

create index notifications_unread on public.notifications (recipient)
  where read_at is null;

alter table public.notifications enable row level security;

create policy "a notification is readable by its recipient"
  on public.notifications
  for select
  to authenticated
  using ((select auth.uid()) = recipient);

-- Only `read_at`, by the column grant below. Marking something read is the one
-- thing a reader does to a note; the words in it are not theirs to change.
create policy "a notification is marked read by its recipient"
  on public.notifications
  for update
  to authenticated
  using ((select auth.uid()) = recipient)
  with check ((select auth.uid()) = recipient);

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Helpers --------------------------------------------------------------------

-- A note to everybody who holds an address. Usually one person, but an address
-- with no linked account gets nothing, which is right: there is nobody to tell.
create function public.notify_address(
  addr text,
  what text,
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
  select profile_id, what, heading, detail, link
  from public.wallet_links
  where address = addr;
$$;

-- The hackathon's name and page, for the text of a note. An event the indexer
-- has not reached yet has neither, and the note still goes out without them.
create function public.hackathon_label(hackathon text)
returns table (name text, page text)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(h.name, 'a hackathon'),
         coalesce('/hackathons/' || h.slug::text || '?tab=find-team', '/hackathons')
  from (select 1) as one
  left join public.hackathons as h on h.contract_id = hackathon;
$$;

revoke execute on function public.notify_address(text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.hackathon_label(text) from public, anon, authenticated;

-- Organizer applications -----------------------------------------------------

create function public.notify_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (recipient, kind, title, body, href)
    select staff.id,
           'application_received',
           'New organizer application',
           new.organization || ' wants to run ' || new.event_name || '.',
           '/admin/organizers'
    from public.platform_staff as staff
    -- A staff member applying for themselves does not need telling.
    where staff.id <> new.applicant;

  elsif old.status = 'pending' and new.status = 'approved' then
    insert into public.notifications (recipient, kind, title, body, href)
    values (
      new.applicant,
      'application_approved',
      'Your organizer application was approved',
      'You can now create ' || new.event_name || '.',
      '/create'
    );

  elsif old.status = 'pending' and new.status = 'rejected' then
    insert into public.notifications (recipient, kind, title, body, href)
    values (
      new.applicant,
      'application_rejected',
      'Your organizer application was not approved',
      coalesce(new.decision_note, 'You are welcome to apply again.'),
      '/organize'
    );
  end if;

  return new;
end;
$$;

create trigger notify_on_application
  after insert or update of status on public.organizer_applications
  for each row execute function public.notify_application();

-- Team invitations -----------------------------------------------------------

create function public.notify_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  event record;
begin
  select * into event from public.hackathon_label(new.contract_id);

  -- New, or sent again after it was answered. Inviting again resets the row,
  -- so the update that sets it back to pending is a fresh invitation.
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending') then
    perform public.notify_address(
      new.invitee,
      'team_invite',
      'You were invited to a team',
      'A team in ' || event.name || ' asked you to join.',
      event.page
    );

  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('accepted', 'declined') then
    perform public.notify_address(
      new.captain,
      'team_invite_answered',
      case new.status when 'accepted' then 'Your invitation was accepted'
                      else 'Your invitation was declined' end,
      'In ' || event.name || '.',
      event.page
    );
  end if;

  return new;
end;
$$;

create trigger notify_on_invite
  after insert or update of status on public.team_invites
  for each row execute function public.notify_invite();

-- Requests to join -----------------------------------------------------------

create function public.notify_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  event record;
  member record;
begin
  select * into event from public.hackathon_label(new.contract_id);

  if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending') then
    -- Every member rather than the captain, for the reason the requests table
    -- gives: nothing here records which member is captain.
    for member in
      select address from public.team_members
      where contract_id = new.contract_id and team_id = new.team_id
    loop
      perform public.notify_address(
        member.address,
        'team_request',
        'Someone asked to join your team',
        'A request in ' || event.name || ' is waiting for the captain.',
        event.page
      );
    end loop;

  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    perform public.notify_address(
      new.applicant,
      'team_request_accepted',
      'You joined a team',
      'Your request in ' || event.name || ' was accepted.',
      event.page
    );
  end if;

  return new;
end;
$$;

create trigger notify_on_request
  after insert or update of status on public.team_requests
  for each row execute function public.notify_request();

-- Live -----------------------------------------------------------------------

-- So the bell lights up while somebody is on the page rather than on their next
-- navigation. Realtime applies the select policy above to each change, so a
-- subscriber only ever hears about their own notes.
alter publication supabase_realtime add table public.notifications;
