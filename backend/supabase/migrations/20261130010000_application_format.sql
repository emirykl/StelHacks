-- How an event will be held, asked on the organizer application.
--
-- Nullable because every application written before this has no answer, and
-- inventing one for them would put a claim in their mouth. The city is asked
-- only when somebody will be in a room, so it is allowed to be empty for an
-- online event and required by the form, not here, for the other two.

alter table public.organizer_applications
  add column format text
    check (format in ('online', 'in_person', 'hybrid')),
  add column city text
    check (city is null or char_length(city) between 1 and 80);
