import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { AvatarPicker } from "./avatar-picker";
import { DeleteAccount } from "./delete-account";
import { WalletLink } from "./wallet-link";
import { Measure } from "../components/primitives";
import { countriesByName } from "../../lib/countries";
import { ProfileForm } from "./profile-form";
import { currentUser, serverClient } from "../../lib/supabase/server";
import { isUnclaimed, nameOf, profileOf, providerPicture } from "../../lib/profile";

/**
 * Everything about the account somebody can change.
 *
 * This was the profile for a while and it was two pages wearing one name. A
 * profile is read: it shows what has been filled in and nothing else, and
 * `/u/[username]` is where that lives now. Settings is worked: every field is a
 * box whether or not it holds anything, the empty ones are the point, and the
 * page ends in a save.
 *
 * Two things and only two: the profile, and the wallet it is linked to. Prizes
 * and signing out used to sit here as well; neither is something a person sets,
 * the record of what they won is on their profile, and leaving is in the menu.
 */

/** Read fresh. A page that shows a stale session is showing somebody else's. */
export const dynamic = "force-dynamic";

export default async function Account() {
  const user = await currentUser();

  /* One door, and it is `/login`. This page used to draw its own sign in form,
     which meant two surfaces could disagree about what signing in looks like
     and one of them would eventually be the stale one. */
  if (user === null) {
    redirect("/login?next=%2Faccount");
  }

  const db = await serverClient();

  /* Created by a trigger the moment the account exists, so this is a read
     rather than an upsert. A page that had to create a profile would be a
     second, weaker place where identity begins. */
  const profile = db === null ? null : await profileOf(db, user.id);

  /*
    What the provider told us about them. The name is offered as a default and
    never written, because a field that fills itself in is a field nobody knows
    they can change. The picture is the exception: it is copied to the profile
    at sign up so other people see a face, and it is replaced here like any
    other. The fallback below covers an account from before that.
  */
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const suggestedName = pick(meta, "full_name") ?? pick(meta, "name");
  const suggestedAvatar = providerPicture(meta);

  const name = nameOf(profile, suggestedName);
  const avatar = profile?.avatarUrl ?? suggestedAvatar;

  /* A username the trigger made up means nobody has filled this in yet, so
     the page is where the profile is created rather than where it is changed.
     Prizes and signing out have no place on a first visit, and the title says
     what is actually being done. */
  const creating = profile !== null && isUnclaimed(profile);

  return (
    <main className="flex-1">
      <section className="border-b border-rule">
        <Measure wide className="py-10 sm:py-12">
          <h1 className="text-[clamp(2rem,4.5vw,3rem)]">
            {creating ? "Create your profile" : "Settings"}
          </h1>

          {creating && (
            <p className="mt-3 max-w-[40rem] text-[1.0625rem] leading-relaxed text-ink-soft">
              Choose a username and tell people who you are. You can change any of
              this later in Settings.
            </p>
          )}
        </Measure>
      </section>

      <Measure wide className="py-12">
        <div className="grid max-w-[52rem] gap-6">
          <Block title="Profile">
            <div className="flex min-w-0 items-center gap-5 border-b border-rule pb-8">
              <AvatarPicker userId={user.id} src={avatar} name={name} />

              <div className="min-w-0">
                <p className="truncate text-[1.1875rem] font-semibold text-ink">{name}</p>

                {profile !== null && !creating && (
                  <p className="mt-0.5 truncate text-[0.9375rem] text-ink-soft">
                    @{profile.username}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-8">
              {profile === null ? (
                <p className="text-[1rem] leading-relaxed text-ink-soft">
                  Your profile could not be read on this deployment, so there is
                  nothing to edit here yet.
                </p>
              ) : (
                <ProfileForm
                  profile={profile}
                  email={user.email ?? null}
                  countries={countriesByName()}
                  suggestedName={suggestedName}
                  creating={creating}
                />
              )}
            </div>
          </Block>

          <Block title="Wallet">
            <WalletLink />
          </Block>

          {/* Last, and only once there is an account worth the name. On a first
              visit it would be the strangest thing on a page about starting. */}
          {!creating && (
            <Block title="Delete account">
              <DeleteAccount />
            </Block>
          )}
        </div>
      </Measure>
    </main>
  );
}

/**
 * A section, as a card with its title in a band across the top.
 *
 * Bare headings stacked down the page read as one long list with no edges
 * between its parts. The card gives each part a boundary and the band makes
 * its title the first thing read, the way the opening summary does.
 */
function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-[1.25rem] bg-paper ring-1 ring-rule">
      <h2 className="border-b border-rule bg-paper-sunk px-6 py-4 text-[1.125rem] font-bold text-ink sm:px-8">
        {title}
      </h2>

      <div className="p-6 sm:p-8">{children}</div>
    </section>
  );
}

function pick(meta: Record<string, unknown> | undefined, field: string): string | null {
  const value = meta?.[field];

  return typeof value === "string" && value.trim().length > 0 ? value : null;
}
