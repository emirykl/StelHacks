-- Put the reviewer's message into the applicant's notification.
--
-- The review screen now has one message box for either answer. A refusal
-- already carried it; an approval said only "you can now create" and dropped
-- whatever the reviewer wrote. Both now show the message when there is one.
-- Cut to the notification's 500 characters, which the message box also caps.

create or replace function public.notify_application()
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
           left(new.organization || ' wants to run ' || new.event_name || '.', 500),
           '/admin/organizers'
    from public.platform_staff as staff
    where staff.id <> new.applicant;

  elsif old.status = 'pending' and new.status = 'approved' then
    insert into public.notifications (recipient, kind, title, body, href)
    values (
      new.applicant,
      'application_approved',
      'Your organizer application was approved',
      left(coalesce(nullif(new.decision_note, ''), 'You can now create ' || new.event_name || '.'), 500),
      '/create'
    );

  elsif old.status = 'pending' and new.status = 'rejected' then
    insert into public.notifications (recipient, kind, title, body, href)
    values (
      new.applicant,
      'application_rejected',
      'Your organizer application was not approved',
      left(coalesce(nullif(new.decision_note, ''), 'You are welcome to apply again.'), 500),
      '/organize'
    );
  end if;

  return new;
end;
$$;
