import { ApplyPanel } from "../components/organizer-apply";
import { currentUser } from "../../lib/supabase/server";
import { standingNow } from "../../lib/standing";

/**
 * Asking to run a hackathon, by filling in the hackathon.
 *
 * The whole form rather than a few questions about it, so what we read is what
 * will be created and nobody types it twice. The same page shows where an
 * application that was already sent has got to.
 */

export const dynamic = "force-dynamic";

export default async function Organize() {
  const [standing, user] = await Promise.all([standingNow(), currentUser()]);

  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-[80rem] px-6 pt-8 pb-16">
        <h1 className="text-[1.5rem] font-bold">Apply to run a hackathon</h1>

        <div className="mt-6">
          <ApplyPanel standing={standing} userId={user?.id ?? null} />
        </div>
      </div>
    </main>
  );
}
