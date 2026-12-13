-- Clearing the bell -----------------------------------------------------------------
--
-- A reader can clear their notifications. Cleared rather than deleted: the
-- rows are also how the judge notices are sent once and only once, and a
-- deleted reminder would be sent again on the collection service's next round.
-- A cleared one stays in the table, out of the reader's list.

alter table public.notifications
  add column dismissed_at timestamptz;

comment on column public.notifications.dismissed_at is
  'When the recipient cleared it from their list. Kept so a notice sent once is not sent again.';

-- Beside `read_at`, the only other thing a reader does to their own note. The
-- existing update policy already limits it to the recipient.
grant update (dismissed_at) on public.notifications to authenticated;
