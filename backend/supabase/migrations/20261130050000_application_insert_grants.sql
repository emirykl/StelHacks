-- Let applicants write the columns the application form gained today.
--
-- The insert grant on this table is per column, so that `status` and the
-- decision columns stay out of an applicant's reach. Columns added later are
-- outside that list until they are named here, and without this every
-- application carrying a format was refused with "permission denied".

grant insert (
  format,
  city,
  x_handle,
  starts_on,
  ends_on,
  team_size,
  solo_allowed,
  judging,
  judges_ready
) on public.organizer_applications to authenticated;
