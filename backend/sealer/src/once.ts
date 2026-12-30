import { rounds } from "./rounds.js";

/** One walk over every hackathon, then exit. The shape a scheduled job wants. */
const said = await rounds();

for (const line of said) {
  console.error(line);
}
