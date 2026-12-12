import { createClient } from "@supabase/supabase-js";

/**
 * What a team last handed in, for the form that lets them change it.
 *
 * Read with the service role, because the gallery's own rule would hide it. A
 * Restricted event shows projects to organizers and judges only, and a team
 * editing its entry before the deadline is neither, yet it plainly may read
 * what it wrote itself. So the check here is membership: the signed in account
 * has to hold an address the indexer recorded on a team of this event, and only
 * that team's row comes back.
 *
 * Server only. The key would be inlined into a client bundle, and the one guard
 * against that is that only the submit page, a server component, imports this.
 */

const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"];

export interface Draft {
  teamId: number;
  /** The track the contract filed the entry under, so a resubmission keeps it. */
  track: string | null;
  title: string;
  summary: string;
  description: string;
  technicalOverview: string;
  contractAddress: string;
  logoUrl: string;
  bannerUrl: string;
  pitchDeckUrl: string;
  repositoryUrl: string;
  liveUrl: string;
  demoVideoUrl: string;
}

export async function draftOf(contractId: string, userId: string): Promise<Draft | null> {
  if (url === undefined || serviceRole === undefined) {
    return null;
  }

  const db = createClient(url, serviceRole, { auth: { persistSession: false } });

  const { data: links } = await db.from("wallet_links").select("address").eq("profile_id", userId);
  const addresses = (links ?? []).map((link) => String(link.address));

  if (addresses.length === 0) {
    return null;
  }

  const { data: seats } = await db
    .from("team_members")
    .select("team_id")
    .eq("contract_id", contractId)
    .in("address", addresses)
    .limit(1);

  const teamId = seats?.[0]?.team_id as number | undefined;

  if (teamId === undefined) {
    return null;
  }

  const [project, submission] = await Promise.all([
    db
      .from("projects")
      .select(
        "title, summary, description, technical_overview, contract_address, logo_url, banner_url, pitch_deck_url, repository_url, live_url, demo_video_url",
      )
      .eq("contract_id", contractId)
      .eq("team_id", teamId)
      .maybeSingle()
      .then((answer) => answer.data as Record<string, unknown> | null),
    db
      .from("submissions")
      .select("track")
      .eq("contract_id", contractId)
      .eq("team_id", teamId)
      .maybeSingle()
      .then((answer) => answer.data as { track?: unknown } | null),
  ]);

  /* Nothing handed in yet: the form starts empty, which is what a first
     submission should look like. */
  if (project === null && submission === null) {
    return null;
  }

  const text = (key: string) => {
    const value = project?.[key];

    return typeof value === "string" ? value : "";
  };

  return {
    teamId,
    track: typeof submission?.track === "string" ? submission.track : null,
    title: text("title"),
    summary: text("summary"),
    description: text("description"),
    technicalOverview: text("technical_overview"),
    contractAddress: text("contract_address"),
    logoUrl: text("logo_url"),
    bannerUrl: text("banner_url"),
    pitchDeckUrl: text("pitch_deck_url"),
    repositoryUrl: text("repository_url"),
    liveUrl: text("live_url"),
    demoVideoUrl: text("demo_video_url"),
  };
}
