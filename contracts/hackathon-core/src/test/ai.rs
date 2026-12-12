//! The AI review standing in for a judge who never scored.

use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{symbol_short, vec, Address, BytesN, String, Vec};

use crate::constitution::{Constitution, JudgingMode};
use crate::errors::Error;
use crate::fixtures::sample_constitution;
use crate::hashing::{ai_scorecard_leaf, scorecard_leaf};
use crate::scorecard::{CriterionScore, Scorecard};
use crate::test::{build_tree, Fixture};

/// A hackathon in its judging window with one project entered, under rules
/// that let the AI stand in.
struct Bench {
    fixture: Fixture,
    team: u32,
}

impl Bench {
    fn new() -> Bench {
        Bench::with(|constitution| constitution.ai_stands_in = true)
    }

    fn with(edit: impl FnOnce(&mut Constitution)) -> Bench {
        let fixture = Fixture::funded_and_open_with(edit);
        let schedule = fixture.client.state().schedule;
        fixture
            .env
            .ledger()
            .set_timestamp(schedule.registration_opens_at + 3_600);

        let captain = Address::generate(&fixture.env);
        fixture.client.apply(&captain);
        let organizer = fixture.organizer.clone();
        fixture.client.approve_application(&organizer, &captain);

        let team = fixture.client.create_team(&captain);
        fixture.client.submit_project(
            &captain,
            &team,
            &symbol_short!("payments"),
            &BytesN::from_array(&fixture.env, &[1u8; 32]),
            &String::from_str(&fixture.env, "ipfs://cid"),
        );

        fixture
            .env
            .ledger()
            .set_timestamp(schedule.submission_closes_at + 1);
        fixture.client.advance_phase();
        fixture
            .env
            .ledger()
            .set_timestamp(schedule.screening_closes_at + 1);
        fixture.client.advance_phase();

        Bench { fixture, team }
    }

    fn sealer(&self) -> Address {
        match self.fixture.client.constitution().judging_mode {
            JudgingMode::Easy(sealer) => sealer,
            JudgingMode::Strict => panic!("the sample hackathon runs the easy mode"),
        }
    }

    fn judge(&self, index: u32) -> Address {
        self.fixture
            .client
            .constitution()
            .judges
            .get(index)
            .unwrap()
            .judge
    }

    fn card(&self, author: &Address, technical: u32, novelty: u32) -> Scorecard {
        Scorecard {
            judge: author.clone(),
            team: self.team,
            scores: vec![
                &self.fixture.env,
                CriterionScore {
                    criterion: symbol_short!("technical"),
                    score: technical,
                },
                CriterionScore {
                    criterion: symbol_short!("novelty"),
                    score: novelty,
                },
            ],
        }
    }

    /// Seals the AI's card while judging is open and returns its proof.
    fn seal_ai(&self, card: &Scorecard) -> Vec<BytesN<32>> {
        let env = &self.fixture.env;
        let (root, proofs) = build_tree(env, &vec![env, ai_scorecard_leaf(env, card)]);

        self.fixture.client.publish_ai_root(&root);

        proofs.get(0).unwrap()
    }

    /// Seals the judges' cards at the close and moves into the reveal.
    fn close_with(&self, cards: &[Scorecard]) -> Vec<Vec<BytesN<32>>> {
        let env = &self.fixture.env;

        let mut leaves = Vec::new(env);
        for card in cards {
            leaves.push_back(scorecard_leaf(env, card));
        }
        let (root, proofs) = build_tree(env, &leaves);

        let closes_at = self.fixture.client.state().schedule.judging_closes_at;
        env.ledger().set_timestamp(closes_at);
        self.fixture.client.publish_score_root(&root);

        env.ledger().set_timestamp(closes_at + 1);
        self.fixture.client.advance_phase();

        proofs
    }
}

/// Without this a project whose bench went quiet would miss the quorum and
/// drop out of the ranking for something it did not do.
#[test]
fn the_ai_fills_only_the_seats_of_judges_who_never_scored() {
    let bench = Bench::new();
    let human = bench.card(&bench.judge(0), 800, 600);
    let ai = bench.card(&bench.sealer(), 500, 500);

    let ai_proof = bench.seal_ai(&ai);
    let proofs = bench.close_with(core::slice::from_ref(&human));

    bench
        .fixture
        .client
        .reveal_score(&human, &proofs.get(0).unwrap());
    bench.fixture.client.reveal_ai_score(&ai, &ai_proof);
    bench.fixture.client.finalize_results();

    let client = &bench.fixture.client;
    assert_eq!(client.score(&bench.team, &bench.judge(0)), 7_200_000);
    assert_eq!(client.score(&bench.team, &bench.judge(1)), 5_000_000);
    assert_eq!(client.score(&bench.team, &bench.judge(2)), 5_000_000);
    assert_eq!(client.score_tally(&bench.team).count, 3);

    let ranking = client.ranking(&symbol_short!("payments"));
    assert_eq!(ranking.len(), 1);
    assert_eq!(ranking.get(0).unwrap().team, bench.team);
}

/// A recusal is a judge declining a project. Filling their seat with the
/// model would undo it.
#[test]
fn a_judge_who_stepped_away_is_not_replaced() {
    let bench = Bench::new();
    let recused = bench.judge(2);
    bench.fixture.client.recuse(&recused, &bench.team);

    let human = bench.card(&bench.judge(0), 800, 600);
    let ai = bench.card(&bench.sealer(), 500, 500);

    let ai_proof = bench.seal_ai(&ai);
    let proofs = bench.close_with(core::slice::from_ref(&human));

    bench
        .fixture
        .client
        .reveal_score(&human, &proofs.get(0).unwrap());
    bench.fixture.client.reveal_ai_score(&ai, &ai_proof);
    bench.fixture.client.finalize_results();

    assert_eq!(bench.fixture.client.score_tally(&bench.team).count, 2);
    assert_eq!(
        bench.fixture.client.try_score(&bench.team, &recused).err(),
        Some(Ok(Error::NotFound))
    );
}

/// Published after the close, the AI's scores could be written knowing whose
/// seat they would fill.
#[test]
fn the_ai_scores_cannot_be_sealed_once_judging_has_closed() {
    let bench = Bench::new();
    let closes_at = bench.fixture.client.state().schedule.judging_closes_at;
    bench.fixture.env.ledger().set_timestamp(closes_at);

    assert_eq!(
        bench
            .fixture
            .client
            .try_publish_ai_root(&BytesN::from_array(&bench.fixture.env, &[7u8; 32]))
            .err(),
        Some(Ok(Error::DeadlinePassed))
    );
}

/// An event that promised human judges must not find a model in the empty
/// seats.
#[test]
fn rules_without_the_clause_take_no_ai_scores() {
    let bench = Bench::with(|_| {});

    assert_eq!(
        bench
            .fixture
            .client
            .try_publish_ai_root(&BytesN::from_array(&bench.fixture.env, &[7u8; 32]))
            .err(),
        Some(Ok(Error::WrongJudgingMode))
    );
}

/// Sealed once, so the set cannot be swapped after the first one is seen.
#[test]
fn the_ai_scores_are_sealed_only_once() {
    let bench = Bench::new();
    let ai = bench.card(&bench.sealer(), 500, 500);
    bench.seal_ai(&ai);

    assert_eq!(
        bench
            .fixture
            .client
            .try_publish_ai_root(&BytesN::from_array(&bench.fixture.env, &[7u8; 32]))
            .err(),
        Some(Ok(Error::RootAlreadyPublished))
    );
}

/// A card that names a judge would let the model's verdict pass for theirs in
/// every place that reads a judge's score.
#[test]
fn an_ai_card_written_in_a_judges_name_is_refused() {
    let bench = Bench::new();
    let posing = bench.card(&bench.judge(1), 900, 900);

    let ai_proof = bench.seal_ai(&posing);
    bench.close_with(&[bench.card(&bench.judge(0), 800, 600)]);

    assert_eq!(
        bench
            .fixture
            .client
            .try_reveal_ai_score(&posing, &ai_proof)
            .err(),
        Some(Ok(Error::ScorecardInvalid))
    );
}

/// A judge's leaf cannot be passed off as the AI's, or the other way round,
/// because the two trees hash under different domains.
#[test]
fn a_judges_leaf_does_not_open_under_the_ai_root() {
    let bench = Bench::new();
    let env = &bench.fixture.env;
    let card = bench.card(&bench.sealer(), 500, 500);

    let (root, proofs) = build_tree(env, &vec![env, scorecard_leaf(env, &card)]);
    bench.fixture.client.publish_ai_root(&root);
    bench.close_with(&[bench.card(&bench.judge(0), 800, 600)]);

    assert_eq!(
        bench
            .fixture
            .client
            .try_reveal_ai_score(&card, &proofs.get(0).unwrap())
            .err(),
        Some(Ok(Error::ProofDoesNotMatchRoot))
    );
}

/// The strict mode has no collection service, so nobody could seal the AI's
/// scores and the promise could not be kept.
#[test]
fn the_clause_needs_a_collection_service_to_seal_the_scores() {
    let env = soroban_sdk::Env::default();
    let mut constitution = sample_constitution(&env);
    constitution.ai_stands_in = true;
    constitution.judging_mode = JudgingMode::Strict;

    assert_eq!(constitution.validate(), Err(Error::ConstitutionInvalid));
}

/// 23.5 is a score now. Without the finer scale two judges who meant it would
/// both have had to round to the same integer.
#[test]
fn a_score_carries_a_tenth_of_a_point() {
    let bench = Bench::new();
    let human = bench.card(&bench.judge(0), 235, 1_000);
    let proofs = bench.close_with(core::slice::from_ref(&human));

    let weighted = bench
        .fixture
        .client
        .reveal_score(&human, &proofs.get(0).unwrap());

    assert_eq!(weighted, 235 * 6_000 + 1_000 * 4_000);
}
