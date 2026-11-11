/**
 * A dressed, open hackathon on testnet that a person walks through by hand.
 *
 * The lifecycle scripts prove the encoders against a live contract, but they
 * run in seconds and with keys nobody holds, so none of the pages can be tried
 * the way an organizer, a judge or a builder would use them. This makes the
 * same event the wizard would make, with artwork and copy, on a schedule that
 * finishes within one working day, and prints every key it generated so each
 * role can be imported into a wallet and played.
 *
 * Built through `lib/constitution.ts` rather than a hand written document, so
 * the event is exactly what the create form produces and not a lookalike.
 *
 *   npx jiti scripts/test-hackathon.mts <banner.png> <logo.png>
 */

import { readFileSync, writeFileSync } from "node:fs";

import sharp from "sharp";
import {
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk/base";
import { Api, Server, assembleTransaction } from "@stellar/stellar-sdk/rpc";

/* Read before the constitution module is used, because it takes the sealer's
   address from the environment and the event has to name the real one. */
for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const match = /^([A-Z_]+)=(.*)$/.exec(line.trim());

  if (match !== null) {
    process.env[match[1]!] ??= match[2]!.replace(/^"|"$/g, "");
  }
}

const { createArgs, feeFor } = await import("../lib/constitution.ts");

const [bannerPath, logoPath] = process.argv.slice(2);

if (bannerPath === undefined || logoPath === undefined) {
  throw new Error("usage: test-hackathon.mts <banner.png> <logo.png>");
}

const RPC = "https://soroban-testnet.stellar.org";
const PASSPHRASE = "Test SDF Network ; September 2015";

/* The two the site deploys today: the core from `app/create/wizard.tsx` and the
   vault from the opening panel. */
const CORE_WASM = "609bea2d0fd05c6570da8d1f63b09ca64dd01820a11f77804d5f70fabcae0e78";
const VAULT_WASM = "afc98888d9321be76160951ce072b52f08c7f3a6a0e29ee1ac9e3c0aa4783ffb";
const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

const supabase = process.env["NEXT_PUBLIC_SUPABASE_URL"]!;
const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"]!;

const server = new Server(RPC);

const organizer = Keypair.random();
const judges = [Keypair.random(), Keypair.random()];

await Promise.all([organizer, ...judges].map((who) => friendbot(who.publicKey())));
console.log("friendbot ✓ organizer and two judges");

const core = await deploy(CORE_WASM);
console.log("core     :", core);

const now = Math.floor(Date.now() / 1000);
const hour = 3_600;

const args = await createArgs(organizer.publicKey(), {
  metadataHash: new Uint8Array(32),
  prizeAsset: XLM,
  tracks: [
    {
      id: "open",
      criteria: [
        { id: "impact", weightBps: 4_000 },
        { id: "technical", weightBps: 3_500 },
        { id: "design", weightBps: 2_500 },
      ],
      prizes: [
        { rank: 1, amount: "500" },
        { rank: 2, amount: "300" },
        { rank: 3, amount: "150" },
      ],
      noAwardAllowed: false,
    },
    {
      id: "defi",
      /* Impact is in both tracks because the tie break names it, and the
         contract refuses a tie break criterion any track does not score. */
      criteria: [
        { id: "impact", weightBps: 3_000 },
        { id: "innovation", weightBps: 3_500 },
        { id: "execution", weightBps: 3_500 },
      ],
      prizes: [{ rank: 1, amount: "200" }],
      /* Allowed here so the no award path can be tried as well. */
      noAwardAllowed: true,
    },
  ],
  judges: judges.map((judge) => ({ address: judge.publicKey(), tracks: [] })),
  judgeQuorum: 1,
  /* A blend, so the vote page, the sealed ballots and the combined ranking all
     have something to do. */
  communityBps: 3_000,
  visibility: 0,
  schedule: {
    registrationOpensAt: now,
    registrationClosesAt: now + 3 * hour,
    submissionOpensAt: now,
    submissionClosesAt: now + 4 * hour,
    screeningClosesAt: now + 5 * hour,
    judgingClosesAt: now + 7 * hour,
  },
  requires: {
    repository: "required",
    demoVideo: "optional",
    liveUrl: "optional",
    pitchDeck: "optional",
    deployedContract: "optional",
  },
  /* Reviewed, so the organizer's approval queue has applications in it. */
  openRegistration: false,
  multiTeamAllowed: false,
  maxTeamSize: 4,
  settlementDelay: 0,
  extensions: { times: 1, seconds: 2 * 86_400 },
  platformFee: feeFor(0, organizer.publicKey())!,
  sponsorship: { topUps: true, maxNewTracks: 2, minBounty: "10" },
});

await call(core, "create", args);
console.log("created  ✓");

const salt = Buffer.from(crypto.getRandomValues(new Uint8Array(32)));
const vault = await call(core, "set_up", [
  xdr.ScVal.scvBytes(Buffer.from(VAULT_WASM, "hex")),
  xdr.ScVal.scvBytes(salt),
]);
console.log("opened   ✓ locked, vault", vault, "funded 1150 XLM, published");

const bannerUrl = await upload(bannerPath, "banner", { width: 1600, height: 1200 });
const logoUrl = await upload(logoPath, "logo", { width: 512, height: 512 });
console.log("artwork  ✓");

const row = {
  contract_id: core,
  slug: "nova-hack",
  name: "Nova Hack",
  tagline: "A one day test run of StelHacks: build on Soroban, get judged under seal, get paid by the contract.",
  location: "Virtual",
  tags: ["soroban", "defi", "payments", "testnet"],
  logo_url: logoUrl,
  banner_url: bannerUrl,
  description: [
    "Nova Hack is a test event for walking every role through StelHacks on testnet, from the first application to the last payment.",
    "",
    "Two tracks. **Open** pays 500, 300 and 150 XLM to its top three and is scored on impact, technical depth and design. **DeFi** pays 200 XLM to one project and is scored on impact, innovation and execution; it may be declared no award if nothing deserves it.",
    "",
    "Applications are reviewed by the organizer. Teams of up to four. Every entry needs a repository; a demo video, live link, pitch deck and deployed contract are welcome.",
    "",
    "Judges score under seal and the crowd votes under seal, ten points across at most three projects. The final score is 70% judges and 30% community, and the vault pays the winners the moment the ranking is final.",
    "",
    "Registration closes three hours after opening, building one hour later, screening one hour after that, and judging and the vote two hours after screening.",
  ].join("\n"),
};

const written = await fetch(`${supabase}/rest/v1/hackathons`, {
  method: "POST",
  headers: {
    apikey: serviceRole,
    Authorization: `Bearer ${serviceRole}`,
    "Content-Type": "application/json",
    Prefer: "return=minimal",
  },
  body: JSON.stringify(row),
});

if (!written.ok) {
  throw new Error(`metadata: ${written.status} ${await written.text()}`);
}

console.log("described ✓ /hackathons/nova-hack");

const keys = {
  core,
  vault,
  slug: "nova-hack",
  organizer: { public: organizer.publicKey(), secret: organizer.secret() },
  judges: judges.map((judge) => ({ public: judge.publicKey(), secret: judge.secret() })),
  schedule: {
    registrationCloses: new Date((now + 3 * hour) * 1000).toISOString(),
    submissionCloses: new Date((now + 4 * hour) * 1000).toISOString(),
    screeningCloses: new Date((now + 5 * hour) * 1000).toISOString(),
    judgingAndVoteClose: new Date((now + 7 * hour) * 1000).toISOString(),
  },
};

const out = process.argv[4] ?? "nova-hack-keys.json";
writeFileSync(out, JSON.stringify(keys, null, 2));
console.log("keys     →", out);

async function friendbot(address: string): Promise<void> {
  const answer = await fetch(`https://friendbot.stellar.org?addr=${address}`);

  if (!answer.ok) {
    throw new Error(`friendbot refused ${address}: ${answer.status}`);
  }
}

async function submit(built: ReturnType<TransactionBuilder["build"]>): Promise<xdr.ScVal | undefined> {
  const simulated = await server.simulateTransaction(built);

  if (Api.isSimulationError(simulated)) {
    throw new Error(simulated.error.slice(0, 400));
  }

  const prepared = assembleTransaction(built, simulated).build();
  prepared.sign(organizer);

  const sent = await server.sendTransaction(prepared);

  if (sent.status === "ERROR") {
    throw new Error(JSON.stringify(sent.errorResult).slice(0, 400));
  }

  const done = await server.pollTransaction(sent.hash, { attempts: 60, sleepStrategy: () => 1000 });

  if (done.status !== "SUCCESS") {
    throw new Error(`transaction ${sent.hash} ended ${done.status}`);
  }

  return done.returnValue;
}

async function call(contractId: string, method: string, values: xdr.ScVal[]): Promise<unknown> {
  const source = await server.getAccount(organizer.publicKey());
  const built = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contractId).call(method, ...values))
    .setTimeout(180)
    .build();

  const returned = await submit(built);

  return returned === undefined ? null : scValToNative(returned);
}

async function deploy(wasmHash: string): Promise<string> {
  const source = await server.getAccount(organizer.publicKey());
  const built = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(
      Operation.createCustomContract({
        address: Address.fromString(organizer.publicKey()),
        wasmHash: Buffer.from(wasmHash, "hex"),
        salt: Buffer.from(crypto.getRandomValues(new Uint8Array(32))),
        constructorArgs: [],
      }),
    )
    .setTimeout(180)
    .build();

  const returned = await submit(built);

  if (returned === undefined) {
    throw new Error("the deploy did not report an address");
  }

  return Address.fromScVal(returned).toString();
}

/** Into the public artwork bucket, re-encoded the way the form's picker does. */
async function upload(
  path: string,
  shape: "banner" | "logo",
  within: { width: number; height: number },
): Promise<string> {
  const body = await sharp(path)
    .resize({ ...within, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 90 })
    .toBuffer();

  const name = `seed/${core}/${shape}-${Date.now()}.webp`;
  const answer = await fetch(`${supabase}/storage/v1/object/hackathon-art/${name}`, {
    method: "POST",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      "Content-Type": "image/webp",
    },
    body,
  });

  if (!answer.ok) {
    throw new Error(`upload ${shape}: ${answer.status} ${await answer.text()}`);
  }

  return `${supabase}/storage/v1/object/public/hackathon-art/${name}`;
}
