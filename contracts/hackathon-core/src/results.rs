use soroban_sdk::{contracttype, Address, BytesN, Vec};

/// A track's move to award nothing, and how far along it is.
//
// The five conditions the product attaches to this power are all here rather
// than in a policy document: the track was marked before the rules locked, the
// reason is recorded, the judges have to sign, the appeal window has to run
// out, and only then does the money move. Every one of them is a line in
// `resolve_no_award`, which is what makes this discretion rather than a
// loophole.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NoAwardCase {
    /// When the organizer opened it, which is where the appeal window counts
    /// from.
    pub opened_at: u64,
    /// Digest of the written reason.
    pub reason: BytesN<32>,
    /// How many judges have signed.
    pub approvals: u32,
    /// Whether it has been settled one way or the other.
    pub resolved: bool,
}

/// One project's place in its track.
//
// No score beside it. What the judges and the AI review gave each project is
// theirs to read while they decide and is never published, so the record here
// is the decision itself.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Placement {
    pub team: u32,
    /// One based, counting down from the winner.
    pub rank: u32,
}

/// Where a list of winners stands.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum PickStatus {
    /// In front of the judges, waiting for enough of them to answer.
    Open = 0,
    /// Turned down, or undone by a disqualification. The track waits for
    /// another list.
    Refused = 1,
    /// Agreed by more than half of the track's judges.
    Agreed = 2,
    /// Settled in the AI review's order, because the judges never settled it.
    ByAi = 3,
}

/// One track's winners, first to last, and how the judges answered them.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct WinnerPick {
    /// Counts up with every new list, so an answer names the one it is for.
    pub round: u32,
    /// The judge who proposed it, or nobody when the AI stood in.
    pub proposed_by: Option<Address>,
    pub teams: Vec<u32>,
    /// Judges who agree, the one who proposed it included.
    pub agreed: u32,
    pub refused: u32,
    pub status: PickStatus,
}

impl WinnerPick {
    pub fn proposed(round: u32, judge: Address, teams: Vec<u32>) -> WinnerPick {
        WinnerPick {
            round,
            proposed_by: Some(judge),
            teams,
            agreed: 1,
            refused: 0,
            status: PickStatus::Open,
        }
    }

    pub fn by_ai(round: u32, teams: Vec<u32>) -> WinnerPick {
        WinnerPick {
            round,
            proposed_by: None,
            teams,
            agreed: 0,
            refused: 0,
            status: PickStatus::ByAi,
        }
    }

    pub fn is_open(&self) -> bool {
        self.status == PickStatus::Open
    }

    pub fn is_decided(&self) -> bool {
        matches!(self.status, PickStatus::Agreed | PickStatus::ByAi)
    }

    /// Closes the list once the answers so far leave only one outcome.
    //
    // Agreement takes more than half of the whole bench rather than of whoever
    // answered. Counting answers alone would let the first two judges of ten
    // decide before the other eight had seen the notification.
    pub fn settle(&mut self, bench: u32) {
        let needed = bench / 2 + 1;

        if self.agreed >= needed {
            self.status = PickStatus::Agreed;
        } else if self.refused > bench.saturating_sub(needed) {
            self.status = PickStatus::Refused;
        }
    }

    /// The same record with its decision taken back.
    pub fn dropped(self) -> WinnerPick {
        WinnerPick {
            status: PickStatus::Refused,
            ..self
        }
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;
    use soroban_sdk::{vec, Env};

    fn after(bench: u32, agreed: u32, refused: u32) -> PickStatus {
        let env = Env::default();
        let mut pick = WinnerPick::proposed(1, Address::generate(&env), vec![&env, 1]);
        pick.agreed = agreed;
        pick.refused = refused;
        pick.settle(bench);

        pick.status
    }

    /// Half is not a majority. If it were, a bench of two would be decided by
    /// whoever pressed first.
    #[test]
    fn a_list_needs_more_than_half_of_the_bench() {
        assert_eq!(after(1, 1, 0), PickStatus::Agreed);
        assert_eq!(after(2, 1, 0), PickStatus::Open);
        assert_eq!(after(2, 2, 0), PickStatus::Agreed);
        assert_eq!(after(3, 2, 0), PickStatus::Agreed);
        assert_eq!(after(10, 5, 0), PickStatus::Open);
        assert_eq!(after(10, 6, 0), PickStatus::Agreed);
    }

    /// Waiting for the last answers to a list that has already lost would hold
    /// the whole event for judges whose answers change nothing.
    #[test]
    fn a_list_closes_as_soon_as_it_can_no_longer_pass() {
        assert_eq!(after(2, 1, 1), PickStatus::Refused);
        assert_eq!(after(3, 1, 1), PickStatus::Open);
        assert_eq!(after(3, 1, 2), PickStatus::Refused);
        assert_eq!(after(10, 1, 4), PickStatus::Open);
        assert_eq!(after(10, 1, 5), PickStatus::Refused);
    }
}
