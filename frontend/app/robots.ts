import type { MetadataRoute } from "next";

import { SITE } from "../lib/site";

/*
  Everything public is open to crawlers. The organizer panel, the judging
  console, the account pages and the API answer only to whoever is signed in,
  so indexing them would only fill the results with login walls.
*/
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/manage/", "/judge/", "/account", "/api/", "/create", "/login", "/auth/"],
    },
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
