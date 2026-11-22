import type { MetadataRoute } from "next";

import { db } from "../lib/chain";
import { SITE } from "../lib/site";
import { PAGES, hrefOf } from "./docs/nav";

/* Rebuilt hourly, so a hackathon created today is in it by the next crawl
   without every request to the file asking the database. */
export const revalidate = 3600;

/**
 * The public pages, and one entry per hackathon.
 *
 * Read from the table of names rather than through `listHackathons`, which
 * asks the chain about every card. A sitemap needs the addresses only.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed: MetadataRoute.Sitemap = [
    { url: SITE, changeFrequency: "daily", priority: 1 },
    { url: `${SITE}/hackathons`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE}/how-it-works`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE}/statistics`, changeFrequency: "daily", priority: 0.5 },
    ...PAGES.map((page) => ({
      url: `${SITE}${hrefOf(page.slug)}`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
  ];

  if (db === null) {
    return fixed;
  }

  const { data } = await db.from("hackathons").select("slug, created_at");

  return [
    ...fixed,
    ...(data ?? []).map((row) => ({
      url: `${SITE}/hackathons/${String(row.slug)}`,
      lastModified: row.created_at ? new Date(String(row.created_at)) : undefined,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
  ];
}
