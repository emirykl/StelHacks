//! Everything the core contract announces.
//!
//! Events are not decoration here. The indexer rebuilds the entire application
//! state from this stream and from nothing else, which is what lets the product
//! claim that no backend decides anything. If a change to the hackathon does
//! not emit an event, it is a change the proof page cannot show, so every state
//! transition has one.
//!
//! Addresses are topics so a client can follow one participant without reading
//! the whole stream. Values that a reader needs but would never filter on, such
//! as a digest, travel in the payload.

use soroban_sdk::{contractevent, Address, BytesN, Env, Symbol, Vec};

use crate::ballot::VoteChoice;
use crate::constitution::Deadline;
use crate::phase::Phase;

/// A hackathon exists and is open for configuration.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Created {
    #[topic]
    pub organizer: Address,
}

/// The draft rules were replaced.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Configured {
    #[topic]
    pub organizer: Address,
}

/// Someone gained or lost the right to review applications.
//
// One event covers both directions, with the direction in the payload, so a
// client following an address sees its whole history under a single name.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CollaboratorChanged {
    #[topic]
    pub collaborator: Address,
    pub added: bool,
}

/// The rules stopped being editable.
//
// The digest travels along because this is the value every later reader
// compares against, and an indexer holding this event never has to call the
// contract to learn what was locked.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RulesLocked {
    pub constitution_hash: BytesN<32>,
}

/// The hackathon knows where its prize lives.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultBound {
    #[topic]
    pub vault: Address,
}

/// The prize is fully funded and the event is open.
//
// This is the moment the status strip a participant reads turns green, so the
// funded amount travels along and nobody has to cross reference two contracts
// to know the prize was real before anyone started building.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Published {
    pub funded: i128,
    pub required: i128,
}

/// Someone asked to take part.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Applied {
    #[topic]
    pub applicant: Address,
}

/// A request was decided.
//
// The reason digest travels with a refusal, so a decision that keeps somebody
// out of a hackathon can never be a silent one.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ApplicationDecided {
    #[topic]
    pub applicant: Address,
    pub approved: bool,
    pub reason: BytesN<32>,
}

/// A team was founded.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TeamFounded {
    #[topic]
    pub captain: Address,
    pub team: u32,
}

/// Someone joined a team.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MemberJoined {
    #[topic]
    pub member: Address,
    pub team: u32,
}

pub fn applied(env: &Env, applicant: &Address) {
    Applied {
        applicant: applicant.clone(),
    }
    .publish(env);
}

pub fn application_decided(env: &Env, applicant: &Address, approved: bool, reason: &BytesN<32>) {
    ApplicationDecided {
        applicant: applicant.clone(),
        approved,
        reason: reason.clone(),
    }
    .publish(env);
}

pub fn team_founded(env: &Env, captain: &Address, team: u32) {
    TeamFounded {
        captain: captain.clone(),
        team,
    }
    .publish(env);
}

pub fn member_joined(env: &Env, member: &Address, team: u32) {
    MemberJoined {
        member: member.clone(),
        team,
    }
    .publish(env);
}

/// Someone left a team.
//
// The captain travels with it because leaving can move the captaincy, and an
// indexer reading only this event should not have to call the contract to
// learn who admits people now.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MemberLeft {
    #[topic]
    pub member: Address,
    pub team: u32,
    pub captain: Address,
}

pub fn member_left(env: &Env, member: &Address, team: u32, captain: &Address) {
    MemberLeft {
        member: member.clone(),
        team,
        captain: captain.clone(),
    }
    .publish(env);
}

/// A project entered the hackathon, or an existing entry was revised.
//
// The digest travels along because this is the value that gets pinned at the
// deadline, and an indexer holding this event can show a participant exactly
// what was frozen.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectSubmitted {
    #[topic]
    pub team: u32,
    pub track: Symbol,
    pub metadata_hash: BytesN<32>,
    pub revised: bool,
}

/// An entry was ruled out during screening.
//
// The project keeps its page. What changes is its standing, and the reason has
// to travel with the decision.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SubmissionInvalidated {
    #[topic]
    pub team: u32,
    pub reason: BytesN<32>,
}

/// The hackathon moved into its next stage.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PhaseAdvanced {
    pub phase: Phase,
}

/// One deadline moved, inside the allowance the rules announced.
//
// This event is the entire difference between the schedule that was hashed and
// the schedule in force, so an indexer holding the constitution and this
// stream can show both and say which is which. The reason travels with it
// because time is the resource participants plan around, and a window that
// moved without a stated cause is indistinguishable from one that moved to
// suit somebody.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DeadlineExtended {
    #[topic]
    pub deadline: Deadline,
    pub moved_to: u64,
    /// What this move cost against the deadline's announced budget.
    pub seconds_added: u64,
    pub reason: BytesN<32>,
}

pub fn deadline_extended(
    env: &Env,
    deadline: Deadline,
    moved_to: u64,
    seconds_added: u64,
    reason: &BytesN<32>,
) {
    DeadlineExtended {
        deadline,
        moved_to,
        seconds_added,
        reason: reason.clone(),
    }
    .publish(env);
}

/// A judge stepped away from one project.
//
// Recorded rather than silent, because a judge quietly not scoring a project
// and a judge declaring a conflict look identical from outside otherwise.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct JudgeRecused {
    #[topic]
    pub judge: Address,
    pub team: u32,
}

/// Every scorecard is now sealed behind one digest.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ScoreRootPublished {
    pub root: BytesN<32>,
}

/// One scorecard was opened.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ScoreRevealed {
    #[topic]
    pub judge: Address,
    pub team: u32,
    /// The weighted total, at full precision.
    pub weighted: u32,
}

/// The AI review's scorecards are now sealed behind one digest.
//
// Published before the judging window closes, so the scores that may stand in
// for a missing judge were fixed while nobody yet knew which judges would be
// missing.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AiRootPublished {
    pub root: BytesN<32>,
}

/// The AI review's scorecard for one project was opened.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AiScoreRevealed {
    #[topic]
    pub team: u32,
    /// The weighted total, at full precision.
    pub weighted: u32,
}

/// The AI review's scores were counted in the seat of a judge who never scored.
//
// An event of its own rather than a `ScoreRevealed` naming the judge, because
// the judge did not write it. Anybody replaying the log can tell a human
// verdict from a substituted one, which is the whole of what makes the rule
// acceptable to the people it ranks.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AiStoodIn {
    #[topic]
    pub judge: Address,
    pub team: u32,
    /// The weighted total, at full precision.
    pub weighted: u32,
}

/// Every community ballot is now sealed behind one digest.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BallotRootPublished {
    pub root: BytesN<32>,
}

/// One ballot was opened and counted.
//
// The whole ballot in one event, because that is the unit the rules count: a
// wallet spends its power once, across up to three projects, and an event per
// project would let a reader who missed one conclude the voter spent less than
// they did.
//
// Counted is not the same as credited. A choice naming a project that was
// ruled out in screening is carried here and adds nothing to that project,
// which is what lets a reader see the ballot as it was cast rather than as it
// landed.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BallotCounted {
    #[topic]
    pub voter: Address,
    pub choices: Vec<VoteChoice>,
}

/// One track's ranking is settled.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TrackRanked {
    #[topic]
    pub track: Symbol,
    /// How many projects made it into the ranking, which is not the same as how
    /// many entered: screened out and short of quorum are both left out.
    pub ranked: u32,
}

/// The result is closed and the money can move.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ResultsFinalized {
    /// When the ranking closed, which is where any safety window counts from.
    pub at: u64,
}

/// A prize reached a winner.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PrizePaid {
    #[topic]
    pub to: Address,
    pub track: Symbol,
    pub rank: u32,
    pub team: u32,
    pub amount: i128,
}

/// The platform took its cut.
//
// Published even when the cut is zero, and that is the useful part. A community
// event that pays nothing and an event whose fee has not been settled yet are
// different states, and without an event for the first one an outside reader
// could only tell them apart by asking the contract. The whole product is built
// so that reading the log is enough.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlatformFeeSettled {
    #[topic]
    pub collector: Address,
    /// What left the vault, at the prize asset's scale.
    pub amount: i128,
    /// The rate it was taken at, which was frozen with the rest of the rules.
    pub bps: u32,
}

/// Settlement was held, or released again.
//
// The reason travels with the hold, because money stopping is the one thing a
// winner cannot investigate for themselves.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SettlementHeld {
    pub paused: bool,
    pub reason: BytesN<32>,
}

/// A track moved to award nothing, or that move was settled.
//
// The reason travels with it and the signature count travels with it, because
// a prize that was announced and then not paid is the single thing a
// participant is most owed an explanation for.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NoAwardOpened {
    #[topic]
    pub track: Symbol,
    pub reason: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NoAwardApproved {
    #[topic]
    pub track: Symbol,
    pub judge: Address,
    pub approvals: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NoAwardResolved {
    #[topic]
    pub track: Symbol,
    pub declared: bool,
    pub returned: i128,
}

pub fn no_award_opened(env: &Env, track: &Symbol, reason: &BytesN<32>) {
    NoAwardOpened {
        track: track.clone(),
        reason: reason.clone(),
    }
    .publish(env);
}

pub fn no_award_approved(env: &Env, track: &Symbol, judge: &Address, approvals: u32) {
    NoAwardApproved {
        track: track.clone(),
        judge: judge.clone(),
        approvals,
    }
    .publish(env);
}

pub fn no_award_resolved(env: &Env, track: &Symbol, declared: bool, returned: i128) {
    NoAwardResolved {
        track: track.clone(),
        declared,
        returned,
    }
    .publish(env);
}

/// A move to end the hackathon early was opened.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CancellationOpened {
    pub reason: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CancellationApproved {
    #[topic]
    pub judge: Address,
    pub approvals: u32,
}

/// The hackathon stopped, and the pool went back along the declared route.
//
// The returned amount travels with it because a cancellation is the one ending
// where nobody receives a prize, and the only question anybody has afterwards
// is where the money went.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HackathonCancelled {
    pub reason: BytesN<32>,
    /// How many judges signed. Zero when the organizer cancelled alone, which
    /// is only possible before anybody had entered.
    pub approvals: u32,
    pub returned: i128,
}

pub fn cancellation_opened(env: &Env, reason: &BytesN<32>) {
    CancellationOpened {
        reason: reason.clone(),
    }
    .publish(env);
}

pub fn cancellation_approved(env: &Env, judge: &Address, approvals: u32) {
    CancellationApproved {
        judge: judge.clone(),
        approvals,
    }
    .publish(env);
}

pub fn hackathon_cancelled(env: &Env, reason: &BytesN<32>, approvals: u32, returned: i128) {
    HackathonCancelled {
        reason: reason.clone(),
        approvals,
        returned,
    }
    .publish(env);
}

/// A case was opened to remove an entry after screening had closed.
//
// The reason travels with it from the first moment, before any judge has
// signed and before the team has answered, because the order matters: a
// removal that states its grounds only once it has already succeeded is not a
// process, it is an announcement.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisqualificationOpened {
    #[topic]
    pub team: u32,
    pub reason: BytesN<32>,
}

/// The team answered, on the record.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AppealSubmitted {
    #[topic]
    pub team: u32,
    pub member: Address,
    pub appeal: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisqualificationApproved {
    #[topic]
    pub team: u32,
    pub judge: Address,
    pub approvals: u32,
}

/// The case was settled, whichever way it went.
//
// A case that fell short of the threshold is published just as loudly as one
// that carried, so a team cleared by the process can point at the same record
// the accusation was made on.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisqualificationResolved {
    #[topic]
    pub team: u32,
    pub upheld: bool,
    pub approvals: u32,
}

pub fn disqualification_opened(env: &Env, team: u32, reason: &BytesN<32>) {
    DisqualificationOpened {
        team,
        reason: reason.clone(),
    }
    .publish(env);
}

pub fn appeal_submitted(env: &Env, team: u32, member: &Address, appeal: &BytesN<32>) {
    AppealSubmitted {
        team,
        member: member.clone(),
        appeal: appeal.clone(),
    }
    .publish(env);
}

pub fn disqualification_approved(env: &Env, team: u32, judge: &Address, approvals: u32) {
    DisqualificationApproved {
        team,
        judge: judge.clone(),
        approvals,
    }
    .publish(env);
}

pub fn disqualification_resolved(env: &Env, team: u32, upheld: bool, approvals: u32) {
    DisqualificationResolved {
        team,
        upheld,
        approvals,
    }
    .publish(env);
}

/// Somebody outside the organizing team added to a prize.
//
// The sponsor is a topic because the wall of names is built by following one
// address, and so is the track, because the page showing a position's worth
// follows that. What a position is now worth travels in the payload as
// `position_now`, so an indexer never has to add up the stream itself and can
// never disagree with the contract about the total.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Sponsored {
    #[topic]
    pub sponsor: Address,
    #[topic]
    pub track: Symbol,
    /// The position backed, or zero when the contribution was spread over
    /// every position in the track. No real rank is zero, so the two cases
    /// never collide.
    pub rank: u32,
    /// What was added to the prize.
    pub amount: i128,
    /// What the platform took on top, paid by the sponsor.
    pub fee: i128,
    /// The frozen tier plus every contribution to it so far, this one
    /// included — or the whole track's, when `rank` is zero.
    pub position_now: i128,
    pub note: BytesN<32>,
}

/// A sponsor asked for a track of their own, and paid for it.
//
// Announced at the request rather than at the decision, so the organizer's
// queue is something the indexer can build rather than something it has to
// poll the contract for, and so a request that is never answered is still
// visible as a request.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TrackProposed {
    #[topic]
    pub sponsor: Address,
    #[topic]
    pub track: Symbol,
    /// What the positions add up to.
    pub total: i128,
    pub fee: i128,
    pub note: BytesN<32>,
}

/// The organizer answered.
//
// One event for both answers, with the answer in the payload, so a client
// following a track sees its whole history under a single name. `returned` is
// what went back to the sponsor, which is the whole of it on a refusal and
// nothing at all on an acceptance.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TrackDecided {
    #[topic]
    pub track: Symbol,
    pub accepted: bool,
    pub returned: i128,
}

/// A prize nobody claimed went back along the announced route.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PrizeSwept {
    #[topic]
    pub track: Symbol,
    pub rank: u32,
    pub amount: i128,
}

#[allow(clippy::too_many_arguments)]
pub fn sponsored(
    env: &Env,
    sponsor: &Address,
    track: &Symbol,
    rank: u32,
    amount: i128,
    fee: i128,
    position_now: i128,
    note: &BytesN<32>,
) {
    Sponsored {
        sponsor: sponsor.clone(),
        track: track.clone(),
        rank,
        amount,
        fee,
        position_now,
        note: note.clone(),
    }
    .publish(env);
}

pub fn track_proposed(
    env: &Env,
    sponsor: &Address,
    track: &Symbol,
    total: i128,
    fee: i128,
    note: &BytesN<32>,
) {
    TrackProposed {
        sponsor: sponsor.clone(),
        track: track.clone(),
        total,
        fee,
        note: note.clone(),
    }
    .publish(env);
}

pub fn track_decided(env: &Env, track: &Symbol, accepted: bool, returned: i128) {
    TrackDecided {
        track: track.clone(),
        accepted,
        returned,
    }
    .publish(env);
}

pub fn prize_swept(env: &Env, track: &Symbol, rank: u32, amount: i128) {
    PrizeSwept {
        track: track.clone(),
        rank,
        amount,
    }
    .publish(env);
}

pub fn prize_paid(env: &Env, to: &Address, track: &Symbol, rank: u32, team: u32, amount: i128) {
    PrizePaid {
        to: to.clone(),
        track: track.clone(),
        rank,
        team,
        amount,
    }
    .publish(env);
}

pub fn platform_fee_settled(env: &Env, collector: &Address, amount: i128, bps: u32) {
    PlatformFeeSettled {
        collector: collector.clone(),
        amount,
        bps,
    }
    .publish(env);
}

pub fn settlement_held(env: &Env, paused: bool, reason: &BytesN<32>) {
    SettlementHeld {
        paused,
        reason: reason.clone(),
    }
    .publish(env);
}

pub fn track_ranked(env: &Env, track: &Symbol, ranked: u32) {
    TrackRanked {
        track: track.clone(),
        ranked,
    }
    .publish(env);
}

pub fn results_finalized(env: &Env, at: u64) {
    ResultsFinalized { at }.publish(env);
}

pub fn ballot_root_published(env: &Env, root: &BytesN<32>) {
    BallotRootPublished { root: root.clone() }.publish(env);
}

pub fn ballot_counted(env: &Env, voter: &Address, choices: &Vec<VoteChoice>) {
    BallotCounted {
        voter: voter.clone(),
        choices: choices.clone(),
    }
    .publish(env);
}

pub fn score_root_published(env: &Env, root: &BytesN<32>) {
    ScoreRootPublished { root: root.clone() }.publish(env);
}

pub fn score_revealed(env: &Env, judge: &Address, team: u32, weighted: u32) {
    ScoreRevealed {
        judge: judge.clone(),
        team,
        weighted,
    }
    .publish(env);
}

pub fn ai_root_published(env: &Env, root: &BytesN<32>) {
    AiRootPublished { root: root.clone() }.publish(env);
}

pub fn ai_score_revealed(env: &Env, team: u32, weighted: u32) {
    AiScoreRevealed { team, weighted }.publish(env);
}

pub fn ai_stood_in(env: &Env, judge: &Address, team: u32, weighted: u32) {
    AiStoodIn {
        judge: judge.clone(),
        team,
        weighted,
    }
    .publish(env);
}

pub fn judge_recused(env: &Env, judge: &Address, team: u32) {
    JudgeRecused {
        judge: judge.clone(),
        team,
    }
    .publish(env);
}

pub fn phase_advanced(env: &Env, phase: Phase) {
    PhaseAdvanced { phase }.publish(env);
}

pub fn project_submitted(
    env: &Env,
    team: u32,
    track: &Symbol,
    metadata_hash: &BytesN<32>,
    revised: bool,
) {
    ProjectSubmitted {
        team,
        track: track.clone(),
        metadata_hash: metadata_hash.clone(),
        revised,
    }
    .publish(env);
}

pub fn submission_invalidated(env: &Env, team: u32, reason: &BytesN<32>) {
    SubmissionInvalidated {
        team,
        reason: reason.clone(),
    }
    .publish(env);
}

pub fn vault_bound(env: &Env, vault: &Address) {
    VaultBound {
        vault: vault.clone(),
    }
    .publish(env);
}

pub fn published(env: &Env, funded: i128, required: i128) {
    Published { funded, required }.publish(env);
}

pub fn hackathon_created(env: &Env, organizer: &Address) {
    Created {
        organizer: organizer.clone(),
    }
    .publish(env);
}

pub fn hackathon_configured(env: &Env, organizer: &Address) {
    Configured {
        organizer: organizer.clone(),
    }
    .publish(env);
}

pub fn collaborator_added(env: &Env, collaborator: &Address) {
    CollaboratorChanged {
        collaborator: collaborator.clone(),
        added: true,
    }
    .publish(env);
}

pub fn collaborator_removed(env: &Env, collaborator: &Address) {
    CollaboratorChanged {
        collaborator: collaborator.clone(),
        added: false,
    }
    .publish(env);
}

pub fn rules_locked(env: &Env, hash: &BytesN<32>) {
    RulesLocked {
        constitution_hash: hash.clone(),
    }
    .publish(env);
}

/// One member's share went back along the announced route.
//
// Kept apart from `PrizeSwept`, which returns a position nobody won at all.
// The two look the same in the vault and mean very different things on the
// page: one says a prize found no winner, the other says a named winner never
// came for their part of it.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ShareSwept {
    #[topic]
    pub track: Symbol,
    pub rank: u32,
    pub member: Address,
    pub amount: i128,
}

pub fn share_swept(env: &Env, track: &Symbol, rank: u32, member: &Address, amount: i128) {
    ShareSwept {
        track: track.clone(),
        rank,
        member: member.clone(),
        amount,
    }
    .publish(env);
}
