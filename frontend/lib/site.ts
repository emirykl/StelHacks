/**
 * The address the site is published under.
 *
 * One spelling everywhere a search engine reads it: the sitemap, robots and the
 * canonical link. Two hosts serving the same pages without saying which is the
 * real one split a site's ranking between them.
 */
export const SITE = "https://stelhacks.xyz";

/**
 * A link the site wrote about itself, opened on whichever host is serving it.
 *
 * Project URIs are contract state and early entries were written from the
 * vercel.app host, so they cannot be rewritten on chain. Reading them as a path
 * keeps a judge on stelhacks.xyz instead of sending them to a copy where their
 * session does not exist. Anything pointing elsewhere is left exactly as given.
 */
export function ownLink(uri: string): string {
  try {
    const url = new URL(uri);
    const host = url.hostname;
    const ours =
      host === new URL(SITE).hostname ||
      host === `www.${new URL(SITE).hostname}` ||
      (host.startsWith("stelhacks") && host.endsWith(".vercel.app")) ||
      host === "localhost";

    return ours ? `${url.pathname}${url.search}${url.hash}` : uri;
  } catch {
    return uri;
  }
}
