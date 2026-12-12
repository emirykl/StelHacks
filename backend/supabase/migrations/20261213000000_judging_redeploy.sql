-- What an organizer wrote about each criterion -----------------------------------
--
-- The contract holds a criterion as a symbol and a weight. What the criterion
-- means at this event is written at creation, read by judges beside the score
-- box and by the AI review as the brief it scores against.
--
-- Shaped as { track symbol: { criterion symbol: description } }. Its digest is
-- the constitution's metadata_hash, frozen at the lock, so the text here can be
-- checked against the chain and a reworded criterion shows.
alter table public.hackathons
  add column criteria jsonb,
  add constraint hackathons_criteria_shape
    check (criteria is null or jsonb_typeof(criteria) = 'object'),
  add constraint hackathons_criteria_length
    check (criteria is null or char_length(criteria::text) <= 40000);

comment on column public.hackathons.criteria is
  'Criterion descriptions by track and criterion symbol. Hashed into the constitution''s metadata_hash.';

-- Scores in tenths ----------------------------------------------------------------
--
-- Constitution version seven keeps a criterion score in tenths of a point, so
-- 23.5 is stored as 235 and a whole card tops out at a thousand times ten
-- thousand. The AI review is written at the contract's scale, so its bounds
-- move with it.
alter table public.ai_reviews
  drop constraint ai_reviews_total_range,
  add constraint ai_reviews_total_range
    check (total_score is null or total_score between 0 and 10000000);

alter table public.ai_review_criteria
  drop constraint ai_review_criteria_score_range,
  add constraint ai_review_criteria_score_range check (score between 0 and 1000);

alter table public.scores
  drop constraint scores_weighted_range,
  add constraint scores_weighted_range check (weighted between 0 and 10000000);

comment on table public.ai_reviews is
  'Machine generated. Advisory, except where the rules let it stand in for a judge who never scored; then the sealed copy in ai_cards is what counts. Not derived from events, so the rebuild must not drop it.';

-- The AI scores that may stand in for a judge -------------------------------------
--
-- A snapshot, taken when the collection service publishes the AI root before
-- judging closes. ai_reviews can still change after that (a judge may ask for a
-- deep read), and a reveal rebuilt from it would no longer match the root the
-- chain holds. These rows are what the root was built from, and only they are
-- ever revealed.
create table public.ai_cards (
  contract_id public.contract_address not null
    references public.hackathons (contract_id) on delete cascade,
  team_id integer not null,
  -- The contract's `Scorecard`: the sealer's address as author, the team, and
  -- one score per criterion in tenths.
  scorecard jsonb not null,
  leaf bytea not null,
  sealed_at timestamptz not null default now(),

  primary key (contract_id, team_id)
);

comment on table public.ai_cards is
  'The AI review scores sealed under the AI root. Written and read by the collection service only.';

alter table public.ai_cards enable row level security;

grant select, insert, update, delete on public.ai_cards to service_role;
