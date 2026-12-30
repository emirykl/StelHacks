//! The handshake between this contract and the TypeScript SDK.
//!
//! Both sides serialize and hash the same values, and the product's central
//! claim rests on them agreeing: a participant rebuilds the constitution from
//! the public page, hashes it in the browser, and compares against what the
//! chain stored. Two implementations that drifted apart would break that
//! quietly, because each one would keep passing its own tests.
//!
//! So the agreement is written down instead. The files under `fixtures/` are
//! the referee. This module proves the contract still produces them; the SDK's
//! own suite proves TypeScript reaches the same values from the same inputs.
//! Neither side can move without the other noticing, because moving means
//! changing a file both of them read.
//!
//! If a change here is deliberate, regenerate the fixtures and expect the
//! TypeScript suite to fail until it is updated to match. That failure is the
//! system working.

extern crate std;

use soroban_sdk::xdr::ToXdr;
use soroban_sdk::{symbol_short, Address, Bytes, Env};
use std::string::String as StdString;

use crate::fixtures::{canonical_constitution, sample_metadata, CANONICAL_CAPTAIN};
use crate::hashing::{hash_constitution, hash_submission_metadata};

/// Fixture contents are trimmed, because a file ending in a newline is the
/// normal thing for a text file to do and neither language should care.
macro_rules! fixture {
    ($name:literal) => {
        include_str!(concat!("../../../../fixtures/", $name)).trim()
    };
}

fn hex(bytes: &[u8]) -> StdString {
    use std::fmt::Write;

    bytes.iter().fold(StdString::new(), |mut out, byte| {
        let _ = write!(out, "{byte:02x}");
        out
    })
}

fn hex_of(bytes: &Bytes) -> StdString {
    hex(&bytes.iter().collect::<std::vec::Vec<u8>>())
}

/// The bytes, before any hashing.
///
/// Checked separately from the digest because the two failures mean different
/// things. A digest that moved while the bytes did not would mean the hashing
/// changed; bytes that moved mean the type itself did, and that is the change
/// that silently invalidates every constitution already locked on chain.
#[test]
fn the_canonical_constitution_serializes_to_the_bytes_both_languages_expect() {
    let env = Env::default();
    let constitution = canonical_constitution(&env);

    assert_eq!(
        hex_of(&constitution.to_xdr(&env)),
        fixture!("constitution.xdr.hex")
    );
}

#[test]
fn the_canonical_constitution_hashes_to_the_digest_both_languages_expect() {
    let env = Env::default();
    let constitution = canonical_constitution(&env);

    assert_eq!(
        hex(&hash_constitution(&env, &constitution).to_array()),
        fixture!("constitution.sha256")
    );
}

#[test]
fn the_canonical_submission_serializes_and_hashes_as_both_languages_expect() {
    let env = Env::default();
    let metadata = sample_metadata(&env, symbol_short!("payments"));

    assert_eq!(
        hex_of(&metadata.clone().to_xdr(&env)),
        fixture!("submission.xdr.hex")
    );
    assert_eq!(
        hex(&hash_submission_metadata(&env, &metadata).to_array()),
        fixture!("submission.sha256")
    );
}

/// One real event, captured whole.
///
/// The indexer rebuilds every derived row from this stream and from nothing
/// else, so the SDK has to be able to read an event exactly as the chain
/// emitted it. Committing a real one means the decoder is measured against
/// what the contract actually publishes rather than against a shape somebody
/// wrote down in TypeScript and believed.
#[test]
fn a_published_event_matches_the_bytes_the_sdk_decodes() {
    use crate::test::Fixture;
    use soroban_sdk::testutils::{Events, Ledger};
    use soroban_sdk::xdr::{Limits, WriteXdr};
    use soroban_sdk::{BytesN, String as SorobanString};

    let fixture = Fixture::funded_and_open();
    let schedule = fixture.client.state().schedule;
    let env = fixture.env.clone();

    env.ledger()
        .set_timestamp(schedule.registration_opens_at + 3_600);

    let captain = Address::from_str(&env, CANONICAL_CAPTAIN);
    fixture.client.apply(&captain);
    let organizer = fixture.organizer.clone();
    fixture.client.approve_application(&organizer, &captain);
    let team = fixture.client.create_team(&captain);

    fixture.client.submit_project(
        &captain,
        &team,
        &symbol_short!("payments"),
        &BytesN::from_array(&env, &[3u8; 32]),
        &SorobanString::from_str(&env, "ipfs://cid"),
    );

    let captured = env.events().all();
    let event = captured.events().last().unwrap();

    assert_eq!(
        hex(&event.to_xdr(Limits::none()).unwrap()),
        fixture!("event-project-submitted.hex")
    );
}
