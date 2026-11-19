/*
  Writes lib/cities.json: for every country, its towns of fifteen thousand
  people or more, largest first, from GeoNames through `all-the-cities`.

  Generated once and committed rather than read at runtime. The source is a
  six megabyte protobuf decoded on import, which is a lot of cold start for a
  dropdown, and the list of a country's cities does not change between deploys.

  Run from frontend/: node scripts/cities.mjs
*/

import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const cities = createRequire(import.meta.url)("all-the-cities");
const byCountry = {};

for (const city of cities) {
  if (city.population < 15_000) {
    continue;
  }

  (byCountry[city.country] ??= []).push(city);
}

const out = {};

for (const [country, list] of Object.entries(byCountry).sort()) {
  const names = [];
  const seen = new Set();

  for (const city of list.sort((a, b) => b.population - a.population)) {
    if (!seen.has(city.name)) {
      seen.add(city.name);
      names.push(city.name);
    }
  }

  out[country] = names;
}

writeFileSync(new URL("../lib/cities.json", import.meta.url), JSON.stringify(out));
