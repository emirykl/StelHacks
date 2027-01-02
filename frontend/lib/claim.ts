import { read } from "./service-db";

/**
 * Ties a new hackathon to the approval it was created from.
 *
 * One approval is worth one hackathon, so it is used up here, on the server and
 * before the hackathon is listed. Asked again for the same contract it says yes
 * again, which is what lets a save that failed halfway be repeated.
 */
export async function claimApproval(account: string, contract: string): Promise<boolean> {
  const mine = `organizer_applications?applicant=eq.${account}&status=eq.approved`;

  if ((await read(`${mine}&contract_id=eq.${contract}&select=id`)).length > 0) {
    return true;
  }

  const [next] = await read(
    `${mine}&contract_id=is.null&plan=not.is.null&select=id&order=submitted_at.desc&limit=1`,
  );

  if (next === undefined) {
    return false;
  }

  /* Still unclaimed is asked again in the write itself, so two hackathons
     racing for one approval cannot both have it. */
  const answer = await fetch(
    `${process.env["NEXT_PUBLIC_SUPABASE_URL"]}/rest/v1/organizer_applications?id=eq.${String(next["id"])}&contract_id=is.null`,
    {
      method: "PATCH",
      headers: {
        apikey: process.env["SUPABASE_SERVICE_ROLE_KEY"]!,
        Authorization: `Bearer ${process.env["SUPABASE_SERVICE_ROLE_KEY"]!}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({ contract_id: contract }),
    },
  ).catch(() => null);

  return answer !== null && answer.ok && ((await answer.json()) as unknown[]).length > 0;
}
