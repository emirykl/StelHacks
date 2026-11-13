"use client";

import { browserClient } from "./supabase/client";

/**
 * A team asking somebody to join it, the other direction of a join request.
 *
 * Nothing here puts anybody on a team. `add_member` needs both signatures, so
 * accepting an invitation means the invitee signs their half and files it as
 * an ordinary request, which the captain then submits. The table only records
 * who was asked.
 */

export interface Invite {
  id: string;
  teamId: number;
  captain: string;
  invitee: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
}

const COLUMNS = "id, team_id, captain, invitee, status";

/** Every invitation in this event the reader is allowed to see. */
export async function invitesFor(contractId: string): Promise<Invite[]> {
  const db = browserClient();

  if (db === null) {
    return [];
  }

  const { data } = await db.from("team_invites").select(COLUMNS).eq("contract_id", contractId);

  return (data ?? []).map((row) => ({
    id: String(row.id),
    teamId: Number(row.team_id),
    captain: String(row.captain),
    invitee: String(row.invitee),
    status: row.status as Invite["status"],
  }));
}

/**
 * Invite somebody, replacing an earlier invitation to the same person.
 *
 * Upserted, because inviting again after a decline is a fresh question rather
 * than a duplicate.
 */
export async function invite(
  contractId: string,
  teamId: number,
  captain: string,
  invitee: string,
): Promise<string | null> {
  const db = browserClient();

  if (db === null) {
    return "Accounts are not configured on this deployment.";
  }

  const { error } = await db.from("team_invites").upsert(
    {
      contract_id: contractId,
      team_id: teamId,
      captain,
      invitee,
      status: "pending",
      decided_at: null,
    },
    { onConflict: "contract_id,team_id,invitee" },
  );

  if (error === null) {
    return null;
  }

  return error.code === "42501"
    ? "Sign in and link this wallet to your account first. A team you just founded can take a few minutes to appear."
    : error.message;
}

/** Record the answer, after the invitee has signed or turned it down. */
export async function answer(id: string, status: "accepted" | "declined" | "cancelled") {
  const db = browserClient();

  if (db === null) {
    return;
  }

  await db
    .from("team_invites")
    .update({ status, decided_at: new Date().toISOString() })
    .eq("id", id);
}
