import { askContract } from "./ask";
import { arg } from "./send";

/**
 * Where each track stands between judging and its winners, read from the chain.
 *
 * One list per track at a time: a judge proposes it, the others answer, and more
 * than half of them agreeing settles it.
 */

export type PickStatus = "open" | "refused" | "agreed" | "ai";

export interface Pick {
  track: string;
  /** Counts up with every new list, and is what an answer has to name. */
  round: number;
  /** Null when the AI review's order was handed in. */
  proposedBy: string | null;
  /** The projects to reward, first place first. */
  teams: number[];
  agreed: number;
  refused: number;
  status: PickStatus;
  /** The judges who have answered this list, the one who proposed it included. */
  answered: string[];
}

/** In the contract's own order. */
const STATUSES: PickStatus[] = ["open", "refused", "agreed", "ai"];

export function isDecided(pick: Pick | undefined): boolean {
  return pick?.status === "agreed" || pick?.status === "ai";
}

/**
 * Every track's list, or null when this hackathon runs an older contract that
 * ranks by score and has no lists at all.
 */
export async function picksOf(
  contractId: string,
  bench: readonly { judge: string; tracks: string[] }[],
  tracks: readonly string[],
): Promise<Record<string, Pick> | null> {
  const found = await Promise.all(
    tracks.map(async (track): Promise<Pick | "none" | "old"> => {
      const answer = await askContract(contractId, "winners", [await arg.symbol(track)]);

      if (!answer.ok) {
        return /non-existent contract function|WasmVm, MissingValue/i.test(answer.why) ? "old" : "none";
      }

      const raw = answer.value as Record<string, unknown>;
      const judges = bench.filter((one) => one.tracks.includes(track)).map((one) => one.judge);
      const answered = await Promise.all(
        judges.map(async (judge) => {
          const said = await askContract(contractId, "has_answered", [
            await arg.symbol(track),
            await arg.address(judge),
          ]);

          return said.ok && said.value === true;
        }),
      );

      return {
        track,
        round: Number(raw["round"]),
        proposedBy: typeof raw["proposed_by"] === "string" ? raw["proposed_by"] : null,
        teams: (raw["teams"] as unknown[]).map(Number),
        agreed: Number(raw["agreed"]),
        refused: Number(raw["refused"]),
        status: STATUSES[Number(raw["status"])] ?? "open",
        answered: judges.filter((_, at) => answered[at]),
      };
    }),
  );

  if (found.includes("old")) {
    return null;
  }

  return Object.fromEntries(
    found.filter((one): one is Pick => typeof one !== "string").map((pick) => [pick.track, pick]),
  );
}
