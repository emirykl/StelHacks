-- More of what a reviewer needs on the organizer application.
--
-- The X account gets its own column now that the website and the handle are
-- asked separately. The dates are real dates picked from a calendar; the free
-- text `event_window` stays and is filled from them, so older rows and anything
-- reading that column keep working. Judging says how winners will be chosen,
-- and whether the judges are already lined up when there are any.
--
-- All nullable, because every application written before this has no answer.

alter table public.organizer_applications
  add column x_handle text
    check (x_handle is null or x_handle ~ '^[A-Za-z0-9_]{1,15}$'),
  add column starts_on date,
  add column ends_on date,
  add column team_size smallint
    check (team_size is null or team_size between 1 and 20),
  add column judging text
    check (judging is null or judging in ('judges', 'community', 'both')),
  add column judges_ready boolean,
  add constraint organizer_applications_dates_in_order
    check (starts_on is null or ends_on is null or ends_on >= starts_on);
