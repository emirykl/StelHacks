import { config } from "dotenv";

config({ path: new URL("../../.env.local", import.meta.url).pathname, quiet: true });

function required(name: string): string {
  const value = process.env[name];

  if (value === undefined || value === "") {
    throw new Error(`${name} is not set. See backend/.env.example.`);
  }

  return value;
}

export const settings = {
  supabaseUrl: required("SUPABASE_URL"),
  serviceRoleKey: required("SUPABASE_SERVICE_ROLE_KEY"),
  rpcUrl: required("STELLAR_RPC_URL"),
  networkPassphrase: required("STELLAR_NETWORK_PASSPHRASE"),
  /** The key of the address the rules name, the only one that may stand in. */
  sealerSecret: required("SEALER_SECRET_KEY"),
  /** Where the site answers, which is what words and sends the judges' notices. */
  siteUrl: process.env["SITE_URL"] || "https://stelhacks.xyz",
  /**
   * How long between rounds. An empty setting is an absent one: read literally,
   * the `SEALER_EVERY_MS=""` of a copied example file is a loop with no wait.
   */
  everyMs: every(),
} as const;

function every(): number {
  const written = process.env["SEALER_EVERY_MS"];
  const asked = written === undefined || written === "" ? Number.NaN : Number(written);

  return Number.isFinite(asked) && asked > 0 ? asked : 120_000;
}
