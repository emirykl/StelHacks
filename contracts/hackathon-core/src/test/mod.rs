//! Tests that drive the contract through its generated client, the way a real
//! caller reaches it.
//!
//! These are kept apart from the unit tests beside each type. A unit test can
//! prove that a rule rejects the wrong input; only a test that registers the
//! contract can prove that the rule is actually reachable from outside, that
//! authorization is demanded, and that storage survives between calls. The
//! product's promises live at that level, so this is where they are checked.

mod adversarial;
mod discretion;
mod funding;
mod interop;
mod judging;
mod lifecycle;
mod registration;
mod settlement;
mod setup;
mod sponsorship;
mod submission;

use soroban_sdk::testutils::{Address as _, IssuerFlags, Ledger};
use soroban_sdk::{symbol_short, Address, BytesN, Env, String, Symbol, Vec};

use crate::constitution::{Constitution, RegistrationPolicy};
use crate::contract::{HackathonCore, HackathonCoreClient};
use crate::fixtures::{sample_constitution, sample_constitution_paying};

/// A registered contract with an organizer holding it, and authorization
/// mocked so a test can say what it is about rather than restating signatures.
pub struct Fixture {
    pub env: Env,
    pub client: HackathonCoreClient<'static>,
    pub organizer: Address,
}

impl Fixture {
    /// A contract that exists but holds no hackathon yet.
    pub fn empty() -> Fixture {
        let env = Env::default();
        env.mock_all_auths();

        let id = env.register(HackathonCore, ());
        let client = HackathonCoreClient::new(&env, &id);
        let organizer = Address::generate(&env);

        Fixture {
            env,
            client,
            organizer,
        }
    }

    /// A hackathon created and sitting in draft.
    pub fn created() -> Fixture {
        let fixture = Fixture::empty();
        let constitution = sample_constitution(&fixture.env);
        fixture.client.create(&fixture.organizer, &constitution);

        fixture
    }

    /// A hackathon whose rules are locked.
    pub fn locked() -> Fixture {
        let fixture = Fixture::created();
        fixture.client.lock_rules();

        fixture
    }

    /// A funded hackathon that has opened for applications.
    pub fn funded_and_open() -> Fixture {
        Fixture::funded_and_open_under(RegistrationPolicy::Reviewed)
    }

    /// The same, for a hackathon whose rules admit everybody on arrival.
    ///
    /// Taken as an argument rather than written as a second setup, because the
    /// two differ in one field and every other step of standing a hackathon up
    /// is the part a registration test is not about.
    pub fn funded_and_open_to_all() -> Fixture {
        Fixture::funded_and_open_under(RegistrationPolicy::Open)
    }

    fn funded_and_open_under(registration: RegistrationPolicy) -> Fixture {
        Fixture::funded_and_open_with(|constitution| constitution.registration = registration)
    }

    /// The same, with one edit made to the rules before they were locked.
    ///
    /// Taking a closure rather than growing an argument list per field. A test
    /// about sponsorship and a test about registration each need exactly one
    /// thing changed and everything else standing a hackathon up is the part
    /// neither of them is about.
    pub fn funded_and_open_with(edit: impl FnOnce(&mut Constitution)) -> Fixture {
        use prize_vault::{PrizeVault, PrizeVaultClient};
        use soroban_sdk::token::StellarAssetClient;

        let fixture = Fixture::locked_with_asset_with(edit);
        let asset = fixture.client.constitution().prize_asset;

        let vault_id = fixture.env.register(PrizeVault, ());
        let vault = PrizeVaultClient::new(&fixture.env, &vault_id);
        vault.create(&fixture.client.address, &asset);
        fixture.client.bind_vault(&vault.address);

        // Asked for rather than written out. The prize table adds up to ten
        // thousand and the pool has to cover the platform's cut on top of it,
        // so a literal here would be a second copy of arithmetic the
        // constitution already performs, and it would go stale the next time
        // either number moves.
        let sponsor = Address::generate(&fixture.env);
        let required = fixture.client.required_funding();
        StellarAssetClient::new(&fixture.env, &asset).mint(&sponsor, &required);
        vault.deposit(&sponsor, &required);

        fixture.client.publish();

        fixture
    }

    /// A hackathon in its judging window with `entries` solo projects entered in
    /// the payments track, numbered from one.
    pub fn judging(entries: u32) -> Fixture {
        Fixture::judging_with(entries, |_| {})
    }

    pub fn judging_with(entries: u32, edit: impl FnOnce(&mut Constitution)) -> Fixture {
        let fixture = Fixture::funded_and_open_with(edit);
        let opens_at = fixture.client.state().schedule.registration_opens_at;
        fixture.env.ledger().set_timestamp(opens_at + 3_600);

        for _ in 0..entries {
            fixture.enter(&symbol_short!("payments"));
        }

        fixture.close_submissions();

        fixture
    }

    /// One person, approved, entering a project alone.
    pub fn enter(&self, track: &Symbol) -> u32 {
        let captain = Address::generate(&self.env);
        self.client.apply(&captain);
        self.client.approve_application(&self.organizer, &captain);

        let team = self.client.create_team(&captain);
        self.client.submit_project(
            &captain,
            &team,
            track,
            &BytesN::from_array(&self.env, &[1u8; 32]),
            &String::from_str(&self.env, "ipfs://cid"),
        );

        team
    }

    /// Walks the clock past submissions and screening into judging.
    pub fn close_submissions(&self) {
        let schedule = self.client.state().schedule;

        self.env
            .ledger()
            .set_timestamp(schedule.submission_closes_at + 1);
        self.client.advance_phase();
        self.env
            .ledger()
            .set_timestamp(schedule.screening_closes_at + 1);
        self.client.advance_phase();
    }

    pub fn judge(&self, index: u32) -> Address {
        self.client.constitution().judges.get(index).unwrap().judge
    }

    /// Two of the three judges settling a track on these projects, in order.
    pub fn choose(&self, track: &Symbol, teams: &Vec<u32>) {
        self.client.propose_winners(&self.judge(0), track, teams);
        let round = self.client.winners(track).round;
        self.client
            .answer_winners(&self.judge(1), track, &round, &true);
    }

    /// Moves to the announced end of judging, unless the clock is already past it.
    pub fn close_judging(&self) {
        let closes_at = self.client.state().schedule.judging_closes_at;
        if self.env.ledger().timestamp() < closes_at {
            self.env.ledger().set_timestamp(closes_at);
        }
    }

    /// The result closed on its date, the way the clock service does it.
    pub fn finalize(&self) {
        self.close_judging();
        self.client.finalize_results();
    }

    /// A locked hackathon whose prize asset is a token contract that exists, so
    /// a vault can be bound to it and money can actually move.
    pub fn locked_with_asset() -> Fixture {
        Fixture::locked_with_asset_with(|_| {})
    }

    fn locked_with_asset_with(edit: impl FnOnce(&mut Constitution)) -> Fixture {
        let fixture = Fixture::empty();

        let issuer = Address::generate(&fixture.env);
        let registered = fixture.env.register_stellar_asset_contract_v2(issuer);

        /* Revocable, as USDC is, so a test can stand in for a winner whose
        account refuses the asset by revoking it. */
        registered.issuer().set_flag(IssuerFlags::RevocableFlag);
        let asset = registered.address();

        let mut constitution = sample_constitution_paying(&fixture.env, asset);
        edit(&mut constitution);

        fixture.client.create(&fixture.organizer, &constitution);
        fixture.client.lock_rules();

        fixture
    }
}
