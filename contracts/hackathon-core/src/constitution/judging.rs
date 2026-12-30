use soroban_sdk::{contracttype, Address};

/// Who the event trusts to run its judging off chain.
//
// What judges and the AI review score is never published, so the chain cannot
// vouch for it. What it can do is name, before anybody enters, the one service
// allowed to hand in the AI review's order for a track the judges left open.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum JudgingMode {
    /// This address may stand in with the AI review's order, once the window
    /// has shut and only where the rules allow it.
    Easy(Address),
    /// Nobody may. The judges decide or nothing is decided.
    Strict,
}

impl JudgingMode {
    /// The address allowed to stand in, if any.
    pub fn sealer(&self) -> Option<Address> {
        match self {
            JudgingMode::Easy(sealer) => Some(sealer.clone()),
            JudgingMode::Strict => None,
        }
    }

    /// Whether a collection service stands between the judge and the chain.
    pub fn relies_on_collection_service(&self) -> bool {
        matches!(self, JudgingMode::Easy(_))
    }
}

#[cfg(test)]
mod test {
    use super::JudgingMode;
    use soroban_sdk::testutils::Address as _;
    use soroban_sdk::{Address, Env};

    #[test]
    fn the_easy_mode_names_the_service_it_leans_on() {
        let env = Env::default();
        let sealer = Address::generate(&env);
        let mode = JudgingMode::Easy(sealer.clone());

        assert!(mode.relies_on_collection_service());
        assert_eq!(mode.sealer(), Some(sealer));
    }

    #[test]
    fn the_strict_mode_leans_on_nobody() {
        assert!(!JudgingMode::Strict.relies_on_collection_service());
        assert_eq!(JudgingMode::Strict.sealer(), None);
    }
}
