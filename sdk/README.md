# @stelhacks/sdk

Read and check a StelHacks hackathon from chain data alone.

Everything here works from what the contracts published: the locked rules, the
entries, the lists of winners the judges signed, and the payments. Judges'
scores are never published, so what you can check is who decided and what was
paid, not how anybody marked.

```bash
npm install @stelhacks/sdk
```

## Fifteen minutes: check a result yourself

The whole point is in `examples/verify-result.ts`, which runs against a finished
hackathon and takes nobody's word for the outcome:

```bash
npx tsx examples/verify-result.ts C<contract id> payments
```

It proves the rules being served are the rules that were locked:

```ts
const constitution = (await core.constitution()).result.unwrap();
const published = (await core.constitution_hash()).result.unwrap();

if (toHex(hashConstitution(constitution)) !== published.toString("hex")) {
  throw new Error("the rules being served are not the rules that were locked");
}
```

Then it reads, for the track you name, who proposed the winners, how many judges
agreed, whether the AI review decided instead, and whether the final result is
that same list:

```ts
const pick = (await core.winners({ track })).result.unwrap();
const ranking = (await core.ranking({ track })).result.unwrap();
```

The example is type checked by `npm run check`, so it cannot quietly rot into a
snippet that no longer compiles.

## What else is in here

**Digests.** `hashConstitution` and `hashSubmissionMetadata` reproduce the
contract's digests exactly. They are checked against the same committed fixtures the contract's own Rust suite asserts on, so neither
side can drift without a suite going red.

**Events.** `decodeEvent` turns a raw Soroban event into named fields using the
contract's own published description, so an event that gains a field starts
returning it with no change here. An event this build does not recognise comes
back marked rather than dropped.

**Submission checks.** `validateSubmission` reports every field an organizer
asked for and the submission does not carry. This lives here rather than in the
contract because the metadata never reaches the chain, only its digest does; a
contract side check would be validating something it cannot see.

## Working on this package

```bash
npm install
npm run bindings   # regenerate from the wasm; needs the Stellar CLI
npm run build
npm run check      # types
npm test
```

The suite reads `contracts/target/wasm32v1-none/release/*.wasm`, so build the
contracts first with `stellar contract build`. That is on purpose: the tests
check the SDK against the artifact the contracts actually produce, including
that the interface it publishes can be parsed at all.

The contents of `bindings/` are generated and committed so that consumers never
need the Stellar CLI. Nothing there is edited by hand, and a test fails if what
is committed stops matching the wasm.
