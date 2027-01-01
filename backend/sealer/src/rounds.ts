import { rpc } from "@stellar/stellar-sdk";
import { PickStatus, spec } from "@stelhacks/sdk";

import { orderOf } from "./ai.js";
import { settings } from "./config.js";
import { core } from "./core.js";
import { everyHackathon, reviewsOf, reviewUnderway, standing } from "./store.js";

/**
 * Seeing that a hackathon in judging ends with winners.
 *
 * Judges choose them and sign for them, and most of the time this has nothing
 * to do. It is here for the bench that goes quiet:
 *
 *   While judging is open     ask for the AI review if nobody has, and let the
 *                             site send whatever notices have come due
 *   Once the window has shut  hand in the AI review's order for every track
 *                             the judges left undecided
 *
 * The contract takes that order from one address only, the one the frozen rules
 * named, and only after the close, and never over a list the judges agreed on.
 * So a fault here can delay a result and cannot replace one.
 */

const JUDGING = 4;

/** Results final, prizes going out, finished. */
const ANNOUNCED = [6, 7, 8];

/** How long after the result the site is still asked to tell participants. */
const NEWS_SECONDS = 24 * 60 * 60;

export async function round(contract: string): Promise<string[]> {
  const client = core(contract);
  const read = (await client.state()).result;

  if (!read.isOk()) {
    return [];
  }

  const state = read.unwrap();

  /* Participants hear once each however often this asks, so a day of asking is
     only there to outlast an outage. */
  if (ANNOUNCED.includes(Number(state.phase)) && Date.now() / 1000 - Number(state.finalized_at) < NEWS_SECONDS) {
    await notices(contract);

    return [];
  }

  if (Number(state.phase) !== JUDGING) {
    return [];
  }

  const said: string[] = [];
  const rules = (await client.constitution()).result.unwrap();
  const reading = rules.ai_stands_in && (await reviewUnderway(contract));

  /* Reported and carried on from: a notice that did not go out must not hold up
     the winners. */
  await notices(contract).catch((thrown: unknown) => {
    said.push(`${contract}: the notices ${thrown instanceof Error ? thrown.message : String(thrown)}`);
  });

  const closed = Date.now() / 1000 >= Number(state.schedule.judging_closes_at);

  if (!closed || !rules.ai_stands_in) {
    return said;
  }

  if (reading) {
    /* An order over half the projects would rank the rest last for not having
       been read yet. */
    said.push(`${contract}: judging is over and the AI review is still reading`);

    return said;
  }

  const [entries, reviews] = await Promise.all([standing(contract), reviewsOf(contract)]);

  for (const track of rules.tracks) {
    const teams = entries.get(track.id) ?? [];

    if (teams.length === 0) {
      continue;
    }

    const pick = (await client.winners({ track: track.id })).result;

    if (pick.isOk() && [PickStatus.Agreed, PickStatus.ByAi].includes(pick.unwrap().status)) {
      continue;
    }

    const order = orderOf(teams, reviews);

    if (order === null) {
      said.push(`${contract}: nobody chose winners for ${track.id} and the AI review scored nothing there`);

      continue;
    }

    const places = rules.prize_tiers.filter((tier) => tier.track === track.id).length;
    const built = await client.stand_in({ track: track.id, teams: order.slice(0, places) });
    const simulation = built.simulation;

    if (simulation !== undefined && rpc.Api.isSimulationError(simulation)) {
      said.push(`${contract}: the AI order for ${track.id} ${refusal(simulation.error)}`);

      continue;
    }

    await built.signAndSend();
  }

  return said;
}

/**
 * Asks the site to send whatever judges or participants are due to hear.
 *
 * The site holds the words, the mail key and the record of who was already
 * told, and it works all three out from the chain, so this only has to knock.
 */
async function notices(contract: string): Promise<void> {
  const answer = await fetch(`${settings.siteUrl}/api/winners`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contract }),
  });

  if (!answer.ok) {
    throw new Error(`were not sent: ${answer.status}`);
  }
}

/** A refusal by its name in the contract, or whatever the network said instead. */
function refusal(error: string): string {
  const code = /Error\(Contract, #(\d+)\)/.exec(error)?.[1];
  const found = spec.errorCases().find((one) => one.value() === Number(code));

  return found === undefined ? error : `was refused: ${found.name().toString()}`;
}

/** Every hackathon, once. */
export async function rounds(): Promise<string[]> {
  const said: string[] = [];

  for (const contract of await everyHackathon()) {
    try {
      said.push(...(await round(contract)));
    } catch (thrown) {
      /* One hackathon's failure is not the others'. The next event in the list
         may be the one whose judging window has just shut. */
      said.push(`${contract}: ${thrown instanceof Error ? thrown.message : String(thrown)}`);
    }
  }

  return said;
}
