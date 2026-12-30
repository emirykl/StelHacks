import { NextResponse } from "next/server";

import { judgeAccess } from "../../../lib/judge-access";
import { namesOf } from "../../../lib/judge-names";
import { asScores, NOTE_LIMIT, type JudgeRoom } from "../../../lib/judge-scores";
import { phaseOf } from "../../../lib/running";
import { read, write } from "../../../lib/service-db";

/**
 * What the judges gave, for the judges.
 *
 * Nobody outside the room gets a number from here: the bench the frozen rules
 * name, the organizer and platform staff, each proved by a wallet the signed in
 * account has linked.
 */

export const dynamic = "force-dynamic";

const JUDGING = 4;

export async function GET(request: Request) {
  const contract = new URL(request.url).searchParams.get("contract") ?? "";
  const seat = await judgeAccess(contract);

  if (seat.access !== "granted") {
    return NextResponse.json({ access: seat.access } satisfies JudgeRoom);
  }

  const bench = seat.rules?.bench ?? [];
  const [names, scores] = await Promise.all([
    namesOf(bench.map((one) => one.judge)),
    read(`judge_scores?contract_id=eq.${contract}&select=team_id,judge,scores,note,updated_at`),
  ]);

  return NextResponse.json({
    access: "granted",
    mine: seat.judges,
    judges: bench.map(({ judge, tracks }) => ({ address: judge, name: names.get(judge) ?? null, tracks })),
    scores: scores.map((row) => ({
      team: Number(row["team_id"]),
      judge: String(row["judge"]),
      scores: row["scores"] as Record<string, number>,
      note: String(row["note"] ?? ""),
      at: String(row["updated_at"]),
    })),
  } satisfies JudgeRoom);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    contract?: unknown;
    team?: unknown;
    track?: unknown;
    scores?: unknown;
    note?: unknown;
  } | null;
  const contract = String(body?.contract ?? "");
  const seat = await judgeAccess(contract);

  if (seat.access === "signed-out") {
    return refuse("Sign in first.", 401);
  }

  const track = String(body?.track ?? "");
  const judge =
    seat.access === "granted"
      ? seat.rules?.bench.find((one) => seat.judges.includes(one.judge) && one.tracks.includes(track))?.judge
      : undefined;

  if (seat.access !== "granted" || judge === undefined) {
    return refuse("Only the judges of this track can score it.", 403);
  }

  const team = Number(body?.team);
  const note = String(body?.note ?? "").trim();
  const scores = asScores(body?.scores, seat.rules?.tracks.find((one) => one.id === track)?.criteria ?? []);

  if (!Number.isInteger(team) || team < 1 || scores === null || note.length > NOTE_LIMIT) {
    return refuse("Give every criterion a score within its points.", 400);
  }

  if ((await phaseOf(contract)) !== JUDGING) {
    return refuse("Judging is not open for this hackathon right now.", 409);
  }

  const saved = await write(
    "judge_scores?on_conflict=contract_id,team_id,judge",
    { contract_id: contract, team_id: team, judge, scores, note, updated_at: new Date().toISOString() },
    "resolution=merge-duplicates,return=minimal",
  );

  if (!saved.ok) {
    console.error(`score for ${contract} not saved: ${saved.status} ${await saved.text()}`);

    return refuse("Your score could not be saved. Try again.", 502);
  }

  return NextResponse.json({ ok: true });
}

function refuse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}
