"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { CityPicker } from "./city-picker";
import { CommitButton } from "../components/commit-button";
import { Mark } from "../components/marks";
import { saveProfile, type Saved } from "./actions";
import { useToast } from "../components/toast";
import { handleFrom, type Site } from "../../lib/handles";
import type { Profile } from "../../lib/profile";

/**
 * Everything about somebody that they typed themselves.
 *
 * A profile that exists saves itself a moment after the last keystroke, so
 * changing one field is not a two step errand. The pause is what keeps a half
 * typed handle from being committed: nothing is sent while somebody is still
 * typing, and an answer that is not valid yet is refused with the reason
 * rather than saved. The button stays for anybody who would rather press it.
 *
 * A first visit is different. Creating the profile is one deliberate press,
 * because it sends somebody to the profile they just made.
 *
 * The labels carry the whole explanation. Every field had a line of grey help
 * under it and together they made a page of instructions for six boxes whose
 * names already said what they were; what those lines actually explained was
 * the shape of a valid answer, and the form now says that only when an answer
 * is wrong, which is when somebody needs it.
 *
 * The links are usernames, and each box shows the address it completes so
 * nobody has to guess whether it wants a name or a link. A pasted link is taken
 * too, and cut down to the username as it lands.
 *
 * Laid out across rather than down, so the whole form is in view at once on a
 * laptop and the button at the end of it needs no scrolling to reach.
 */

const START: Saved = { ok: false, message: null };

/** How long after the last change an existing profile saves itself. */
const SETTLE_MS = 900;

export function ProfileForm({
  profile,
  email,
  countries,
  suggestedName,
  creating = false,
}: {
  profile: Profile;
  /** Shown, never edited. It belongs to the account this session came in on. */
  email: string | null;
  /**
   * Named on the server and handed over, rather than named here.
   *
   * `Intl.DisplayNames` is backed by whatever ICU data the runtime carries, and
   * Node's is not the browser's: the server called one island "Falkland Islands
   * (Islas Malvinas)" and Chrome called it "Falkland Islands", which is a
   * hydration mismatch that throws the whole form away and rebuilds it on the
   * client. One of the two has to win, and it has to be the one that rendered
   * the HTML.
   */
  countries: { code: string; name: string }[];
  /** What the provider called them, offered when they have not said otherwise. */
  suggestedName: string | null;
  /** A first visit: the save creates the profile and then shows it. */
  creating?: boolean;
}) {
  const [state, act, saving] = useActionState(saveProfile, START);
  const router = useRouter();
  const toast = useToast();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const pressed = useRef(false);
  const [country, setCountry] = useState(profile.country ?? "");

  /* Once created, the person is shown what they made rather than left looking
     at the form they just filled in. */
  useEffect(() => {
    if (creating && state.ok && state.username !== undefined) {
      toast("Your account has been created.");
      router.push(`/u/${state.username}`);

      return;
    }

    /* A press of the button is answered with a toast. Autosaves stay quiet:
       one would arrive every time somebody paused while typing. */
    if (!creating && pressed.current && state !== START) {
      pressed.current = false;

      if (state.ok) {
        toast("Profile saved.");
      } else if (state.message !== null) {
        toast(state.message, "error");
      }
    }
  }, [creating, state, router, toast]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  /* Dispatched rather than submitted: a submitted form is reset when its
     action finishes, which would throw away anything typed while it saved. */
  function save() {
    if (form.current === null) {
      return;
    }

    const data = new FormData(form.current);

    setDirty(false);
    startTransition(() => act(data));
  }

  function changed() {
    if (creating) {
      return;
    }

    setDirty(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(save, SETTLE_MS);
  }

  return (
    <form
      ref={form}
      onChange={changed}
      onSubmit={(event) => {
        event.preventDefault();
        window.clearTimeout(timer.current);
        pressed.current = true;
        save();
      }}
      className="grid grid-cols-1 gap-5 sm:grid-cols-6"
    >
      <Field
        name="displayName"
        label="Display name"
        defaultValue={profile.displayName ?? suggestedName ?? ""}
        placeholder="Ada Lovelace"
      />

      <Field
        name="username"
        label="Username"
        defaultValue={creating ? "" : profile.username}
        placeholder="ada"
      />

      {/* Read only, and not part of the save. It is the address the account was
          created with, and it is changed at the provider it came from. */}
      <label className="grid min-w-0 grid-cols-1 gap-1.5 sm:col-span-2">
        <span className="text-[0.875rem] font-semibold text-ink">Email</span>

        <input
          value={email ?? "no address on this account"}
          readOnly
          aria-readonly
          tabIndex={-1}
          className="h-11 min-w-0 cursor-default truncate bg-paper-sunk px-3.5 text-[1rem] text-ink-soft rounded-[0.875rem] ring-1 ring-inset ring-ink/80 outline-none"
        />
      </label>

      {/* A list for the country, and the cities of that country offered under
          the box beside it.

          The country is picked because it is stored as a code and read back as
          a name, and free text would put Turkey, Türkiye and TR in three rows
          that no query could ever bring together. */}
      <div className="grid grid-cols-1 gap-5 sm:col-span-6 sm:grid-cols-2">
        <label className="grid gap-1.5">
          <span className="text-[0.875rem] font-semibold text-ink">Country</span>

          <select
            name="country"
            value={country}
            onChange={(event) => setCountry(event.target.value)}
            className="h-11 w-full min-w-0 appearance-none bg-paper bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2016%2016%22%20fill%3D%22none%22%20stroke%3D%22%23a8a29c%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22m4%206%204%204%204-4%22/%3E%3C/svg%3E')] bg-[length:1rem] bg-[right_0.875rem_center] bg-no-repeat pl-3.5 pr-10 text-[1rem] text-ink rounded-[0.875rem] ring-1 ring-inset ring-ink/80 outline-none transition-shadow duration-150 ease-settle focus:ring-2 focus:ring-ink"
          >
            <option value="">Not saying</option>

            {countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
        </label>

        <CityPicker key={country} country={country} initial={country === (profile.country ?? "") ? profile.city ?? "" : ""} onPick={changed} />
      </div>

      <Handle site="github" label="GitHub" prefix="github.com/" defaultValue={profile.github ?? ""} />
      <Handle site="x" label="X" prefix="x.com/@" defaultValue={profile.x ?? ""} />
      <Handle site="linkedin" label="LinkedIn" prefix="linkedin.com/in/" defaultValue={profile.linkedin ?? ""} />

      <label className="grid gap-1.5 sm:col-span-6">
        <span className="text-[0.875rem] font-semibold text-ink">Bio</span>

        <textarea
          name="bio"
          defaultValue={profile.bio ?? ""}
          rows={2}
          maxLength={500}
          placeholder="What you build, in a sentence."
          className="resize-y bg-paper p-3 text-[1rem] leading-relaxed text-ink rounded-[0.875rem] ring-1 ring-inset ring-ink/80 outline-none transition-shadow duration-150 ease-settle focus:ring-2 focus:ring-ink"
        />
      </label>

      <div className="grid justify-items-center gap-3 pt-2 text-center sm:col-span-6">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <CommitButton type="submit" disabled={saving}>
            {saving ? "Saving" : creating ? "Create account" : "Save changes"}
          </CommitButton>

          {!creating && (
            <span className="text-[0.8125rem] text-ink-soft">(Don&rsquo;t forget to save your changes)</span>
          )}
        </div>

        {/* A save is answered by a toast now, so this line only says what
            is happening or what still has to be done. */}
        {creating ? (
          <p className="max-w-[22rem] text-[0.8125rem] leading-snug text-ink-faint">
            Your account is created only when you press <span className="font-semibold text-ink-soft">Create account</span>.
          </p>
        ) : saving || dirty ? (
          <p className="text-[0.9375rem] text-ink-faint" role="status">
            Saving changes…
          </p>
        ) : null}

        {/* An autosave that failed has no toast to carry it, so the reason
            stays here until the next save. */}
        {!saving && !dirty && !state.ok && state.message !== null && (
          <p className="w-full text-[0.9375rem] leading-relaxed text-broken" role="status">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}

const BOX =
  "flex h-11 items-center bg-paper px-3.5 rounded-[0.875rem] ring-1 ring-inset ring-ink/80 transition-shadow duration-150 ease-settle focus-within:ring-2 focus-within:ring-ink";

function Field({
  name,
  label,
  defaultValue,
  placeholder,
}: {
  name: string;
  label: string;
  defaultValue: string;
  placeholder?: string;
}) {
  return (
    <label className="grid min-w-0 grid-cols-1 gap-1.5 sm:col-span-2">
      <span className="text-[0.875rem] font-semibold text-ink">{label}</span>

      <div className={BOX}>
        <input
          name={name}
          defaultValue={defaultValue}
          placeholder={placeholder}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-[1rem] text-ink outline-none"
        />
      </div>
    </label>
  );
}

/** An account somewhere else: the address is printed, and only the username is typed. */
function Handle({
  site,
  label,
  prefix,
  defaultValue,
}: {
  site: Site;
  label: string;
  prefix: string;
  defaultValue: string;
}) {
  return (
    <label className="grid min-w-0 grid-cols-1 gap-1.5 sm:col-span-2">
      <span className="flex items-center gap-1.5 text-[0.875rem] font-semibold text-ink">
        <Mark where={site} className="size-[0.9375rem]" />
        {label}
      </span>

      <div className={BOX}>
        <span className="shrink-0 text-[1rem] font-semibold text-ink">{prefix}</span>

        <input
          name={site}
          defaultValue={handleFrom(site, defaultValue)}
          placeholder="username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(event) => {
            /* On a paste rather than on every key, so a name is never rewritten
               under somebody's hands. The form's own change handler runs after
               this one and saves what is left in the box. */
            if ((event.nativeEvent as InputEvent).inputType === "insertFromPaste") {
              event.target.value = handleFrom(site, event.target.value);
            }
          }}
          onBlur={(event) => {
            event.target.value = handleFrom(site, event.target.value);
          }}
          className="w-0 min-w-0 flex-1 bg-transparent text-[1rem] text-ink outline-none"
        />
      </div>
    </label>
  );
}
