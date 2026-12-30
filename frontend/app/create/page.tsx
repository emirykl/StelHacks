import { redirect } from "next/navigation";

import { ButtonLink } from "../components/primitives";
import { Wizard } from "./wizard";
import { currentUser, serverClient } from "../../lib/supabase/server";
import { ownApplication, suggestionFrom, tierOf } from "../../lib/organizing";

/**
 * Writing a hackathon's rules.
 *
 * Three gates before the form now, and none is decoration. Signing in is who
 * the draft belongs to. Being an approved organizer is whether this site will
 * carry the event at all. A connected wallet is what signs it onto the chain and
 * what the contract will treat as the organizer from then on. Showing the form
 * without all three would let somebody fill in twenty fields and then find out.
 *
 * The middle gate is the one added last and it is the one that was missing
 * entirely: this page had no link into it from anywhere in the product and no
 * check on whoever typed the address, which is the worst pair of properties a
 * page can have. It could not be found by the people it was for and it could be
 * used by everybody else.
 *
 * It fails closed. If the grant cannot be read the answer is no, because the
 * failure mode of the other arrangement is a stranger running an event under
 * our name while a database is unreachable.
 */

export const dynamic = "force-dynamic";

export default async function Create({ searchParams }: PageProps<"/create">) {
  /* An existing hackathon whose draft rules are being rewritten, when there is
     one. The same form writes both, because it is the same document; what
     changes is one call at the end of it. */
  const { edit } = await searchParams;
  const editing = typeof edit === "string" && edit.length === 56 ? edit : null;

  const user = await currentUser();
  const db = user === null ? null : await serverClient();

  /* The grant answers both questions at once: whether they may create anything,
     and what this event will be charged. Reading the tier rather than calling
     `may_organize` separately keeps the two from ever disagreeing, which is the
     kind of disagreement that quotes somebody a rate they were not granted. */
  const tier = db === null || user === null ? null : await tierOf(db, user.id);

  /* Sent to the application rather than refused. Somebody who pressed "Create a
     hackathon" without a grant wants exactly what that page offers, and it also
     shows where a request they already sent has got to. */
  if (user !== null && tier === null) {
    redirect("/organize");
  }

  /* An approved application already said what this event is called and when it
     runs, so nobody types it twice. Only until that event exists: a second
     hackathon starts from an empty form. */
  const application =
    db === null || user === null || editing !== null ? null : await ownApplication(db, user.id);

  const made =
    db === null || application === null
      ? null
      : (await db.from("hackathons").select("contract_id").eq("name", application.eventName).limit(1))
          .data;

  const suggested =
    application?.status === "approved" && made?.length === 0 ? suggestionFrom(application) : null;

  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-[80rem] px-6 pt-8 pb-16">
        <h1 className="text-[1.5rem] font-bold">
          {editing === null ? "Create a hackathon" : "Edit the rules"}
        </h1>

        <div className="mt-6">
          {user === null ? (
            /* Sent to the one page that knows how signing in works rather than
               carrying a second copy of it. A form here would be a way in that
               the sign in page does not offer, which is how the two drift. */
            <ButtonLink href="/login?next=%2Fcreate">Sign in to start</ButtonLink>
          ) : (
            <Wizard userId={user.id} editing={editing} suggested={suggested} />
          )}
        </div>
      </div>
    </main>
  );
}
