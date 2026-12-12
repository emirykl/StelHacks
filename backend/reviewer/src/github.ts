import { settings } from "./config.js";

/**
 * What a repository says about itself, as it stood when submissions closed.
 *
 * Everything is read at the commit that was current at the deadline, not at
 * the tip. A repository that grows after the close would otherwise be reviewed
 * as something that was never submitted, and the teams who stopped on time
 * would be compared against the ones who did not.
 */

export interface Repository {
  owner: string;
  name: string;
}

export function repositoryOf(url: string | null): Repository | null {
  if (url === null) {
    return null;
  }

  const found = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(
    url.trim(),
  );

  return found === null ? null : { owner: found[1]!, name: found[2]! };
}

/** The commit that was the tip of the default branch at `before`. */
export async function commitAt(repo: Repository, before: Date): Promise<string> {
  const listed = (await ask(
    `/repos/${repo.owner}/${repo.name}/commits?until=${before.toISOString()}&per_page=1`,
  )) as { sha?: string }[];

  const sha = listed[0]?.sha;

  if (sha === undefined) {
    throw new Error("the repository has no commit from before submissions closed");
  }

  return sha;
}

async function ask(path: string): Promise<unknown> {
  const answer = await fetchPaced(`https://api.github.com${path}`);

  if (!answer.ok) {
    throw new Error(`GitHub answered ${answer.status} for ${path}`);
  }

  return answer.json();
}

/**
 * One request, waiting out the rate limit rather than failing the project.
 *
 * Five thousand an hour covers a thousand quick reviews exactly, so a large run
 * can reach the limit. When it does, the right thing is to wait for the window
 * to reset: a project skipped for a rate limit would be reviewed without its
 * repository and scored as though it had none.
 */
async function fetchPaced(url: string, accept = "application/vnd.github+json"): Promise<Response> {
  for (;;) {
    const answer = await fetch(url, {
      headers: {
        Accept: accept,
        Authorization: `Bearer ${settings.githubToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "stelhacks-reviewer",
      },
    });

    const remaining = answer.headers.get("x-ratelimit-remaining");

    if ((answer.status === 403 || answer.status === 429) && remaining === "0") {
      const reset = Number(answer.headers.get("x-ratelimit-reset") ?? 0) * 1000;
      const wait = Math.max(reset - Date.now(), 0) + 1_000;

      console.log(`GitHub rate limit reached, waiting ${Math.ceil(wait / 1000)}s`);
      await new Promise((wake) => setTimeout(wake, wait));
      continue;
    }

    return answer;
  }
}
