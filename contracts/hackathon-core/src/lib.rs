#![no_std]

//! The authority for a single hackathon.
//!
//! It holds the locked constitution, enforces the lifecycle, records submissions,
//! and takes the winners from the judges the rules named. What the judges and the
//! AI review scored stays off chain; who won, and who agreed to it, does not.

mod constitution;
mod contract;
mod errors;
mod events;
#[cfg(test)]
mod fixtures;
mod hashing;
mod organizers;
mod phase;
mod results;
mod roster;
mod sponsorship;
mod state;
mod storage;
mod submission;
#[cfg(test)]
mod test;
mod vault;

pub use constitution::{
    total_prize_amount, validate_prize_tiers, validate_tie_break, Constitution, Criterion,
    Deadline, DiscretionPolicy, ExtensionPolicy, JudgeAssignment, JudgingMode, PlatformFee,
    PrizeTier, ProjectVisibility, RefundRoute, RegistrationPolicy, Schedule, SettlementMode,
    SponsorshipPolicy, TeamPolicy, TieBreakRule, Track, VotePolicy, CONSTITUTION_VERSION,
    DEFAULT_MAX_CHOICES, DEFAULT_VOTE_POWER, FEE_TOTAL_BPS, MAX_CRITERION_SCORE,
    MAX_PLATFORM_FEE_BPS, MAX_SETTLEMENT_SAFETY_WINDOW, MAX_TEAM_SIZE, MAX_VOTE_POWER,
    MIN_TEAM_SIZE, VOTE_SPLIT_TOTAL_BPS, WEIGHT_TOTAL_BPS,
};
pub use contract::{DeadlineMove, HackathonCore, HackathonCoreClient};
pub use errors::Error;
pub use hashing::{hash_constitution, hash_submission_metadata};
pub use organizers::OrganizingTeam;
pub use phase::Phase;
pub use results::{NoAwardCase, PickStatus, Placement, WinnerPick};
pub use roster::{ApplicationStatus, Registration, Team};
pub use sponsorship::{Split, Sponsorship, MAX_SPONSORSHIPS};
pub use state::{ExtensionUsage, HackathonState};
pub use storage::DataKey;
pub use submission::{
    FieldRule, Submission, SubmissionMetadata, SubmissionRequirements, SubmissionStatus,
};
pub use vault::{Vault, VaultClient};
