-- The application form no longer asks how many hackers are expected.
--
-- The column was required, so a form that stopped sending it was refused.
-- Kept rather than dropped, because earlier applications answered it.

alter table public.organizer_applications
  alter column participants_estimate drop not null;
