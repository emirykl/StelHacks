-- Whether one person may enter alone, asked as its own question on the
-- organizer application rather than as a team size of one.
--
-- Nullable, because applications written before this were never asked.

alter table public.organizer_applications
  add column solo_allowed boolean;
