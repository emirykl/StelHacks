import { createClient } from "@supabase/supabase-js";

import type { Reviewed } from "./ai.js";
import { settings } from "./config.js";

/** What this service reads, which is the AI review and the entries it covered. */
const db = createClient(settings.supabaseUrl, settings.serviceRoleKey, {
  auth: { persistSession: false },
});

/** Every hackathon the product knows about, read fresh on each round. */
export async function everyHackathon(): Promise<string[]> {
  const { data, error } = await db.from("hackathons").select("contract_id");

  if (error !== null) {
    throw new Error(`could not read the hackathons: ${error.message}`);
  }

  return data.map((row) => String(row.contract_id));
}

/** The projects still in the running, by track. */
export async function standing(contract: string): Promise<Map<string, number[]>> {
  const { data, error } = await db
    .from("submissions")
    .select("team_id, track")
    .eq("contract_id", contract)
    .eq("status", 0);

  if (error !== null) {
    throw new Error(`could not read the submissions: ${error.message}`);
  }

  const tracks = new Map<string, number[]>();

  for (const row of data) {
    const track = String(row.track);

    tracks.set(track, [...(tracks.get(track) ?? []), Number(row.team_id)]);
  }

  return tracks;
}

export async function reviewsOf(contract: string): Promise<Reviewed[]> {
  const { data, error } = await db
    .from("ai_reviews")
    .select("team_id, stage, total_score")
    .eq("contract_id", contract)
    .eq("status", "reviewed");

  if (error !== null) {
    throw new Error(`could not read the AI reviews: ${error.message}`);
  }

  return data.map((row) => ({
    team: Number(row.team_id),
    stage: row.stage === "deep" ? "deep" : "quick",
    total: row.total_score === null ? null : Number(row.total_score),
  }));
}

/** How long after a failed review another is asked for. */
const RETRY_AFTER_MS = 60 * 60_000;

/**
 * Makes sure the AI review an event promised exists, and says whether one is
 * still being read.
 *
 * An event whose judges may choose nobody has to have the AI's order by the
 * close, whether or not anybody pressed the button. A run somebody already made
 * is left alone. One that failed is asked for again an hour later, because it
 * would otherwise leave the prizes with nobody to decide them.
 */
export async function reviewUnderway(contract: string): Promise<boolean> {
  const { data, error } = await db
    .from("ai_review_runs")
    .select("status, requested_at")
    .eq("contract_id", contract)
    .eq("stage", "quick")
    .order("requested_at", { ascending: false })
    .limit(1);

  if (error !== null) {
    throw new Error(`could not read the AI review runs: ${error.message}`);
  }

  const latest = data[0];

  if (latest !== undefined && latest.status !== "failed") {
    return latest.status === "queued" || latest.status === "running";
  }

  if (latest !== undefined && Date.now() - Date.parse(String(latest.requested_at)) < RETRY_AFTER_MS) {
    return false;
  }

  /* A conflict is a deep run already in flight, which the next round sees. */
  await db.from("ai_review_runs").insert({ contract_id: contract, stage: "quick" });

  return true;
}
