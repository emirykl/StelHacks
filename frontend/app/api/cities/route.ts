import { NextResponse } from "next/server";

import cities from "../../../lib/cities.json";

/**
 * A country's cities, largest first, for the city picker on the profile form.
 *
 * Served on request rather than shipped with the form: the whole list is three
 * hundred kilobytes and somebody filling in a profile needs one country of it.
 * The list only changes when it is regenerated, so a browser may keep it.
 */
export function GET(request: Request) {
  const country = (new URL(request.url).searchParams.get("country") ?? "").toUpperCase();
  const names = (cities as Record<string, string[]>)[country] ?? [];

  return NextResponse.json(names, {
    headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" },
  });
}
