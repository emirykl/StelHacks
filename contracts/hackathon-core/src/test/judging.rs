//! Judging: how a bench settles on winners, and what happens when it does not.

use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{symbol_short, Address, BytesN, Symbol, Vec};

use crate::errors::Error;
use crate::phase::Phase;
use crate::results::PickStatus;
use crate::test::Fixture;

fn payments() -> Symbol {
    symbol_short!("payments")
}

fn teams<const N: usize>(fixture: &Fixture, teams: [u32; N]) -> Vec<u32> {
    Vec::from_array(&fixture.env, teams)
}

fn reason(fixture: &Fixture) -> BytesN<32> {
    BytesN::from_array(&fixture.env, &[7u8; 32])
}

/// The order is the judges' own. Nothing on chain knows how anybody scored, so
/// nothing on chain may rearrange what they agreed on.
#[test]
fn winners_stand_in_the_order_the_judges_gave_them() {
    let fixture = Fixture::judging(3);
    fixture.choose(&payments(), &teams(&fixture, [3, 1]));
    fixture.finalize();

    let ranking = fixture.client.ranking(&payments());
    assert_eq!(ranking.len(), 2);
    assert_eq!(ranking.get(0).unwrap().team, 3);
    assert_eq!(ranking.get(1).unwrap().team, 1);
}

/// Participants were told a date. An early close would let whoever made the
/// call first announce the winners, and pay them, whenever they pleased.
#[test]
fn judges_may_agree_early_and_the_result_still_waits_for_the_date() {
    let fixture = Fixture::judging(2);
    let closes_at = fixture.client.state().schedule.judging_closes_at;
    fixture.choose(&payments(), &teams(&fixture, [1, 2]));
    assert!(fixture.env.ledger().timestamp() < closes_at);

    fixture.env.ledger().set_timestamp(closes_at - 1);
    assert_eq!(
        fixture.client.try_finalize_results().err(),
        Some(Ok(Error::DeadlineNotReached))
    );

    fixture.env.ledger().set_timestamp(closes_at);
    fixture.client.finalize_results();
    assert_eq!(fixture.client.phase(), Phase::Finalization);
}

/// One judge of three speaking for the bench is the thing the answers exist to
/// prevent.
#[test]
fn one_judge_of_three_decides_nothing_alone() {
    let fixture = Fixture::judging(2);

    assert!(!fixture.client.propose_winners(
        &fixture.judge(0),
        &payments(),
        &teams(&fixture, [1, 2])
    ));
    assert_eq!(fixture.client.winners(&payments()).status, PickStatus::Open);
    fixture.close_judging();
    assert_eq!(
        fixture.client.try_finalize_results().err(),
        Some(Ok(Error::WinnersNotChosen))
    );
}

/// A bench of one has nobody to ask, and must not wait for an answer that can
/// never come.
#[test]
fn a_judge_alone_on_the_bench_decides_at_once() {
    let fixture = Fixture::judging_with(2, |rules| {
        while rules.judges.len() > 1 {
            rules.judges.pop_back();
        }
        rules.judge_quorum = 1;
        rules.discretion.disqualification_threshold = 1;
        rules.discretion.cancellation_threshold = 1;
    });

    assert!(fixture.client.propose_winners(
        &fixture.judge(0),
        &payments(),
        &teams(&fixture, [2, 1])
    ));
}

/// Counting the proposer's own answer again would let one judge be two of the
/// three.
#[test]
fn a_judge_answers_a_list_once() {
    let fixture = Fixture::judging(2);
    let proposer = fixture.judge(0);
    fixture
        .client
        .propose_winners(&proposer, &payments(), &teams(&fixture, [1, 2]));

    assert_eq!(
        fixture
            .client
            .try_answer_winners(&proposer, &payments(), &1, &true)
            .err(),
        Some(Ok(Error::AlreadySigned))
    );
    assert!(fixture.client.has_answered(&payments(), &proposer));
    assert!(!fixture.client.has_answered(&payments(), &fixture.judge(1)));
}

/// A bench that disagrees has to be able to try again, and the new list has to
/// earn its own answers.
#[test]
fn a_refused_list_makes_room_for_another_with_no_answers_carried_over() {
    let fixture = Fixture::judging(2);
    let track = payments();
    fixture
        .client
        .propose_winners(&fixture.judge(0), &track, &teams(&fixture, [1, 2]));
    fixture
        .client
        .answer_winners(&fixture.judge(1), &track, &1, &false);
    fixture
        .client
        .answer_winners(&fixture.judge(2), &track, &1, &false);
    assert_eq!(fixture.client.winners(&track).status, PickStatus::Refused);

    fixture
        .client
        .propose_winners(&fixture.judge(1), &track, &teams(&fixture, [2, 1]));
    let second = fixture.client.winners(&track);
    assert_eq!((second.round, second.agreed, second.refused), (2, 1, 0));

    assert!(fixture
        .client
        .answer_winners(&fixture.judge(2), &track, &2, &true));
    assert_eq!(
        fixture.client.winners(&track).teams,
        teams(&fixture, [2, 1])
    );
}

/// Otherwise the fastest judge could wipe out a list others were agreeing to.
#[test]
fn a_judge_cannot_write_over_another_judges_open_list() {
    let fixture = Fixture::judging(2);
    fixture
        .client
        .propose_winners(&fixture.judge(0), &payments(), &teams(&fixture, [1, 2]));

    assert_eq!(
        fixture
            .client
            .try_propose_winners(&fixture.judge(1), &payments(), &teams(&fixture, [2, 1]))
            .err(),
        Some(Ok(Error::PickAlreadyMade))
    );
}

/// A judge reads one list and signs; if another replaced it meanwhile, that
/// signature must not count for the one they never saw.
#[test]
fn an_answer_lands_only_on_the_list_it_was_given_to() {
    let fixture = Fixture::judging(2);
    let proposer = fixture.judge(0);
    fixture
        .client
        .propose_winners(&proposer, &payments(), &teams(&fixture, [1, 2]));
    fixture
        .client
        .propose_winners(&proposer, &payments(), &teams(&fixture, [2, 1]));

    assert_eq!(
        fixture
            .client
            .try_answer_winners(&fixture.judge(1), &payments(), &1, &true)
            .err(),
        Some(Ok(Error::PickNotOpen))
    );
}

/// Money follows an agreed list, so reopening it would be reopening a payment.
#[test]
fn an_agreed_list_cannot_be_replaced() {
    let fixture = Fixture::judging(2);
    fixture.choose(&payments(), &teams(&fixture, [1, 2]));

    assert_eq!(
        fixture
            .client
            .try_propose_winners(&fixture.judge(0), &payments(), &teams(&fixture, [2, 1]))
            .err(),
        Some(Ok(Error::PickAlreadyMade))
    );
}

#[test]
fn only_the_judges_the_rules_named_take_part() {
    let fixture = Fixture::judging(2);
    let stranger = Address::generate(&fixture.env);
    fixture
        .client
        .propose_winners(&fixture.judge(0), &payments(), &teams(&fixture, [1, 2]));

    assert_eq!(
        fixture
            .client
            .try_propose_winners(&stranger, &payments(), &teams(&fixture, [1, 2]))
            .err(),
        Some(Ok(Error::NotJudge))
    );
    assert_eq!(
        fixture
            .client
            .try_answer_winners(&stranger, &payments(), &1, &true)
            .err(),
        Some(Ok(Error::NotJudge))
    );
}

/// A list the vault could not pay as written: a place left empty while a
/// project stands ready for it, one project paid twice, one too many, or one
/// that entered something else.
#[test]
fn a_list_that_does_not_fit_the_prizes_is_refused() {
    let fixture = Fixture::judging(3);

    for wrong in [
        teams(&fixture, []),
        teams(&fixture, [1]),
        teams(&fixture, [1, 1]),
        teams(&fixture, [1, 2, 3]),
    ] {
        assert_eq!(
            fixture
                .client
                .try_propose_winners(&fixture.judge(0), &payments(), &wrong)
                .err(),
            Some(Ok(Error::WinnersInvalid))
        );
    }

    assert_eq!(
        fixture
            .client
            .try_propose_winners(
                &fixture.judge(0),
                &symbol_short!("defi"),
                &teams(&fixture, [1])
            )
            .err(),
        Some(Ok(Error::WinnersInvalid))
    );
}

/// Two places and one project is an ordinary small track, and it still has a
/// winner.
#[test]
fn a_track_with_fewer_projects_than_places_names_them_all() {
    let fixture = Fixture::judging(1);
    fixture.choose(&payments(), &teams(&fixture, [1]));
    fixture.finalize();

    assert_eq!(fixture.client.ranking(&payments()).len(), 1);
}

/// Each track is its own decision. Closing on the first would leave the other
/// track's money with nobody to go to.
#[test]
fn every_track_with_projects_has_to_be_decided() {
    let fixture = Fixture::funded_and_open();
    let opens_at = fixture.client.state().schedule.registration_opens_at;
    fixture.env.ledger().set_timestamp(opens_at + 3_600);
    let paid = fixture.enter(&payments());
    let lent = fixture.enter(&symbol_short!("defi"));
    fixture.close_submissions();

    fixture.choose(&payments(), &teams(&fixture, [paid]));
    fixture.close_judging();
    assert_eq!(
        fixture.client.try_finalize_results().err(),
        Some(Ok(Error::WinnersNotChosen))
    );

    fixture.choose(&symbol_short!("defi"), &teams(&fixture, [lent]));
    fixture.finalize();
    assert_eq!(
        fixture
            .client
            .ranking(&symbol_short!("defi"))
            .get(0)
            .unwrap()
            .team,
        lent
    );
}

/// The organizer may take out a spam entry while the judges are reading, but a
/// list that may name it has to be made again.
#[test]
fn an_entry_removed_during_judging_reopens_its_track() {
    let fixture = Fixture::judging(3);
    fixture
        .client
        .propose_winners(&fixture.judge(0), &payments(), &teams(&fixture, [1, 2]));
    fixture.client.invalidate_submission(&1, &reason(&fixture));

    assert_eq!(
        fixture.client.winners(&payments()).status,
        PickStatus::Refused
    );
    assert_eq!(
        fixture
            .client
            .try_propose_winners(&fixture.judge(0), &payments(), &teams(&fixture, [1, 2]))
            .err(),
        Some(Ok(Error::SubmissionNotEligible))
    );
    fixture.choose(&payments(), &teams(&fixture, [2, 3]));
}

/// An organizer able to remove a chosen winner would be able to veto the bench
/// one project at a time.
#[test]
fn the_organizer_cannot_remove_a_project_once_the_track_is_decided() {
    let fixture = Fixture::judging(2);
    fixture.choose(&payments(), &teams(&fixture, [1, 2]));

    assert_eq!(
        fixture
            .client
            .try_invalidate_submission(&1, &reason(&fixture))
            .err(),
        Some(Ok(Error::PickAlreadyMade))
    );
}

mod standing_in {
    use super::*;

    fn bench(entries: u32) -> Fixture {
        Fixture::judging_with(entries, |rules| rules.ai_stands_in = true)
    }

    /// Without this a bench that went quiet would hold every winner's money.
    #[test]
    fn a_track_the_judges_left_open_takes_the_ai_order() {
        let fixture = bench(3);
        fixture
            .client
            .propose_winners(&fixture.judge(0), &payments(), &teams(&fixture, [1, 2]));
        fixture.close_judging();

        fixture
            .client
            .stand_in(&payments(), &teams(&fixture, [3, 2]));
        fixture.finalize();

        let pick = fixture.client.winners(&payments());
        assert_eq!(pick.status, PickStatus::ByAi);
        assert_eq!(pick.proposed_by, None);
        assert_eq!(fixture.client.ranking(&payments()).get(0).unwrap().team, 3);
    }

    /// The judges were promised the whole window.
    #[test]
    fn the_ai_waits_for_the_window_to_shut() {
        let fixture = bench(2);

        assert_eq!(
            fixture
                .client
                .try_stand_in(&payments(), &teams(&fixture, [1, 2]))
                .err(),
            Some(Ok(Error::DeadlineNotReached))
        );
    }

    #[test]
    fn the_ai_never_overrules_an_agreed_list() {
        let fixture = bench(2);
        fixture.choose(&payments(), &teams(&fixture, [1, 2]));
        fixture.close_judging();

        assert_eq!(
            fixture
                .client
                .try_stand_in(&payments(), &teams(&fixture, [2, 1]))
                .err(),
            Some(Ok(Error::PickAlreadyMade))
        );
    }

    /// Entrants who were promised human judges cannot find out at the close
    /// that a model decided.
    #[test]
    fn rules_without_the_clause_keep_the_ai_out() {
        let fixture = Fixture::judging(2);
        fixture.close_judging();

        assert_eq!(
            fixture
                .client
                .try_stand_in(&payments(), &teams(&fixture, [1, 2]))
                .err(),
            Some(Ok(Error::WrongJudgingMode))
        );
    }

    /// A late bench is better than no result, for as long as the AI review has
    /// not produced one either.
    #[test]
    fn judges_may_still_decide_after_the_window_if_nobody_else_has() {
        let fixture = bench(2);
        fixture.close_judging();
        fixture.choose(&payments(), &teams(&fixture, [2, 1]));
        fixture.finalize();

        assert_eq!(fixture.client.phase(), Phase::Finalization);
    }
}
