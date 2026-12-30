import { canWrite, linkedToAccount, organizerOf } from "./authority";
import { rulesFor, type Rules } from "./rules";
import { currentUser, serverClient } from "./supabase/server";

/**
 * Whether the signed in account may stand in this event's judging room.
 *
 * A judge named in the frozen rules, the organizer the contract records, or
 * platform staff. The first two are checked against every wallet the account
 * has proved it holds, because a judge's key is the one the rules name, not
 * whichever wallet happens to be connected.
 *
 * Asked of the chain rather than of the indexer's copy of it, so a judge is not
 * refused for the minutes it takes the indexer to catch up.
 */
export type JudgeAccess =
  | { access: "signed-out" }
  | { access: "denied" }
  | {
      access: "granted";
      userId: string;
      rules: Rules | null;
      /** The judge wallets this account holds, empty for an organizer or staff. */
      judges: string[];
    };

export async function judgeAccess(contract: string): Promise<JudgeAccess> {
  if (contract.length !== 56 || !canWrite()) {
    return { access: "denied" };
  }

  const user = await currentUser();

  if (user === null) {
    return { access: "signed-out" };
  }

  const [rules, organizer, staff] = await Promise.all([
    rulesFor(contract).catch(() => null),
    organizerOf(contract),
    isStaff(),
  ]);

  const [held, organizing] = await Promise.all([
    Promise.all((rules?.judgeAddresses ?? []).map((address) => linkedToAccount(address, user.id))),
    organizer === null ? false : linkedToAccount(organizer, user.id),
  ]);
  const judges = (rules?.judgeAddresses ?? []).filter((_, at) => held[at]);

  return staff || organizing || judges.length > 0
    ? { access: "granted", userId: user.id, rules, judges }
    : { access: "denied" };
}

async function isStaff(): Promise<boolean> {
  const db = await serverClient();

  if (db === null) {
    return false;
  }

  const { data } = await db.rpc("is_staff");

  return data === true;
}
