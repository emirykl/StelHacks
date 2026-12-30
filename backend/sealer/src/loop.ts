import { settings } from "./config.js";
import { rounds } from "./rounds.js";

/** The same walk as `once.ts`, repeated, for a machine that stays up. */
for (;;) {
  try {
    for (const said of await rounds()) {
      console.error(said);
    }
  } catch (thrown) {
    console.error(`could not walk the hackathons: ${thrown}`);
  }

  await new Promise((wake) => setTimeout(wake, settings.everyMs));
}
