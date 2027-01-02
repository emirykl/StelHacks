-- An application is now the whole hackathon form, and one approval creates one
-- hackathon.
--
-- `plan` is everything the applicant filled in: tracks, criteria, prizes,
-- dates, judges and rules. The reviewer decides on it and the create page signs
-- exactly that, so nobody is approved for one event and creates another.
--
-- `contract_id` is the hackathon it became. Written by the site with the service
-- role once the contract exists, and by no client.
--
-- Both nullable, because applications from before this have neither.

alter table public.organizer_applications
  add column plan jsonb
    check (plan is null or (jsonb_typeof(plan) = 'object' and pg_column_size(plan) <= 200000)),
  add column contract_id public.contract_address unique;

-- The insert grant on this table is per column. `contract_id` stays out of it.
grant insert (plan) on public.organizer_applications to authenticated;
