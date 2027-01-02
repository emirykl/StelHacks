import { redirect } from "next/navigation";

import { ButtonLink } from "../components/primitives";
import { Wizard } from "./wizard";
import { currentUser, serverClient } from "../../lib/supabase/server";
import { readyApplication, tierOf } from "../../lib/organizing";

/**
 * Putting an approved hackathon on chain.
 *
 * Every hackathon is filled in at `/organize` and read by us first. What opens
 * here is the plan that was approved, with one thing left to do: connect a
 * wallet and sign it. Without an approval waiting, the application is where
 * somebody who came to create one belongs.
 *
 * The same page rewrites the draft rules of a hackathon that already exists,
 * which needs the grant an approval leaves behind.
 *
 * It fails closed. If neither can be read the answer is no, because the failure
 * mode of the other arrangement is a stranger running an event under our name
 * while a database is unreachable.
 */

export const dynamic = "force-dynamic";

export default async function Create({ searchParams }: PageProps<"/create">) {
  const { edit } = await searchParams;
  const editing = typeof edit === "string" && edit.length === 56 ? edit : null;

  const user = await currentUser();
  const db = user === null ? null : await serverClient();
  const application =
    db === null || user === null || editing !== null ? null : await readyApplication(db, user.id);

  if (user !== null) {
    const allowed = editing === null ? application !== null : db !== null && (await tierOf(db, user.id)) !== null;

    if (!allowed) {
      redirect("/organize");
    }
  }

  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-[80rem] px-6 pt-8 pb-16">
        <h1 className="text-[1.5rem] font-bold">{editing === null ? "Create your hackathon" : "Edit the rules"}</h1>

        {application !== null && (
          <p className="mt-1 text-[1rem] text-ink-soft">
            Your application is approved. Check the dates, then confirm with your wallet.
          </p>
        )}

        <div className="mt-6">
          {user === null ? (
            /* Sent to the one page that knows how signing in works rather than
               carrying a second copy of it. A form here would be a way in that
               the sign in page does not offer, which is how the two drift. */
            <ButtonLink href="/login?next=%2Fcreate">Sign in to start</ButtonLink>
          ) : (
            <Wizard userId={user.id} editing={editing} approved={application?.plan ?? null} />
          )}
        </div>
      </div>
    </main>
  );
}
