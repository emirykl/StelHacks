/**
 * The database as the service role, for route handlers only.
 *
 * Never import this from a client component: the key would be inlined into the
 * bundle.
 */
const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"];

function headers(more: Record<string, string> = {}): Record<string, string> {
  return { apikey: serviceRole!, Authorization: `Bearer ${serviceRole!}`, ...more };
}

/** The rows, or none. A failed read is a page with less on it, not a crash. */
export async function read(path: string): Promise<Record<string, unknown>[]> {
  const answer = await fetch(`${url}/rest/v1/${path}`, { headers: headers(), cache: "no-store" }).catch(() => null);

  if (answer === null || !answer.ok) {
    return [];
  }

  const rows = (await answer.json().catch(() => [])) as unknown;

  return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
}

export function write(path: string, row: Record<string, unknown>, prefer: string): Promise<Response> {
  return fetch(`${url}/rest/v1/${path}`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json", ...(prefer === "" ? {} : { Prefer: prefer }) }),
    body: JSON.stringify(row),
  });
}

/** Notes these judges once, and answers with the addresses that were new to it. */
export async function tellOnce(
  notice: { once: string; to: string[]; heading: string; detail: string },
  link: string,
): Promise<string[]> {
  const answer = await write(
    "rpc/tell_once",
    { addrs: notice.to, event: notice.once, heading: notice.heading, detail: notice.detail, link },
    "",
  ).catch(() => null);

  if (answer === null || !answer.ok) {
    console.error(`notice ${notice.once} not sent: ${answer === null ? "unreachable" : `${answer.status} ${await answer.text()}`}`);

    return [];
  }

  return ((await answer.json()) as { email: string }[]).map((row) => row.email);
}
