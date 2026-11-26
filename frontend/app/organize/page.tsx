import { ApplyPanel } from "../components/organizer-apply";
import { Measure } from "../components/primitives";
import { standingNow } from "../../lib/standing";

/**
 * The same panel, at an address.
 *
 * The modal is the way most people meet this, opened over the page they were
 * reading. A page is needed anyway for the two cases a modal cannot serve:
 * somebody who was sent to sign in and has to land somewhere afterwards, and
 * somebody who was sent a link to this by a colleague.
 *
 * It renders the identical component rather than its own copy of the form, so
 * the two can never end up asking for different things.
 */

export const dynamic = "force-dynamic";

export default async function Organize() {
  const standing = await standingNow();

  return (
    <main className="flex-1">
      <section>
        <Measure wide className="pt-14 pb-2 sm:pt-16">
          <h1 className="text-[clamp(2rem,4.5vw,3rem)] font-bold">Organizer application</h1>
        </Measure>
      </section>

      <Measure wide className="pt-8 pb-16">
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,48rem)_1fr]">
          <ApplyPanel standing={standing} />

          {/* The mascot from the listing, so the wide right half of the page
              is the product's face rather than empty paper. Hidden where the
              form already takes the whole width. */}
          <div className="hidden lg:block">
            <div className="sticky top-28 mx-auto aspect-[4/3] w-full max-w-[26rem] overflow-hidden">
              <img src="/gif/cat.gif" alt="" width={440} height={330} className="size-full object-cover" />
            </div>
          </div>
        </div>
      </Measure>
    </main>
  );
}
