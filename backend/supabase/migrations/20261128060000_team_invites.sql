-- A captain inviting somebody onto their team.
--
-- The other direction of `team_requests`. `add_member` needs the captain's and
-- the member's signatures, so an invitation cannot put anybody on a team: it
-- asks them to. Accepting is the invitee signing their half and filing it as an
-- ordinary request, which the captain then submits. The chain decides
-- membership; this table only says who was asked.
--
-- The worst a forged row can do is show somebody an invitation that fails when
-- they act on it, and the insert policy below closes even that: only an address
-- on the team can send one.

create table public.team_invites (
  id uuid primary key default gen_random_uuid(),
  contract_id public.contract_address not null,
  team_id integer not null,
  -- Who sent it, an address on the team.
  captain public.stellar_address not null,
  -- Who it is for.
  invitee public.stellar_address not null,

  status text not null default 'pending',
  decided_at timestamptz,
  created_at timestamptz not null default now(),

  -- One live invitation per person per team. Inviting again resets it.
  unique (contract_id, team_id, invitee),

  constraint team_invites_team_id_positive check (team_id > 0),
  constraint team_invites_not_self check (captain <> invitee),
  constraint team_invites_status check (status in ('pending', 'accepted', 'declined', 'cancelled'))
);

comment on table public.team_invites is
  'An invitation from a team to a participant. The chain, not this table, decides membership.';

create index team_invites_by_invitee on public.team_invites (invitee)
  where status = 'pending';

create index team_invites_by_team on public.team_invites (contract_id, team_id);

alter table public.team_invites enable row level security;

-- Read: the person invited, and anybody on the team that invited them.
create policy "an invitation is readable by the person invited"
  on public.team_invites
  for select
  to authenticated
  using (public.holds_address(invitee));

create policy "an invitation is readable by the team that sent it"
  on public.team_invites
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.team_members as member
      where member.contract_id = team_invites.contract_id
        and member.team_id = team_invites.team_id
        and public.holds_address(member.address)
    )
  );

-- Write: sent only from an address the sender holds and that is on the team.
create policy "an invitation is sent by the team"
  on public.team_invites
  for insert
  to authenticated
  with check (
    public.holds_address(captain)
    and exists (
      select 1
      from public.team_members as member
      where member.contract_id = team_invites.contract_id
        and member.team_id = team_invites.team_id
        and member.address = team_invites.captain
    )
  );

-- Answered by the person invited, or withdrawn by the team.
create policy "an invitation is answered by the person invited"
  on public.team_invites
  for update
  to authenticated
  using (public.holds_address(invitee))
  with check (public.holds_address(invitee));

create policy "an invitation is withdrawn by the team"
  on public.team_invites
  for update
  to authenticated
  using (public.holds_address(captain))
  with check (public.holds_address(captain));

grant select, insert, update on public.team_invites to authenticated;
