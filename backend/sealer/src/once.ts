import { rounds } from "./rounds.js";

/**
 * One walk over every hackathon, then exit.
 *
 * The timer in `server.ts` only runs where a process stays up, and nothing in
 * this deployment does: the routes are Vercel functions that live for one
 * request. So a judging window used to close with every card held and none of
 * them on chain until somebody started the process by hand, and the clock,
 * which waits for the root before leaving Judging, waited with it.
 *
 * This is the same walk as one run of a scheduled job, the shape the clock and
 * the indexer already have. No port is opened, because a run that listens is a
 * run that never ends.
 */
const said = await rounds();

for (const line of said) {
  console.error(line);
}
