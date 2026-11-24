"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { CommitButton } from "../components/commit-button";
import { Mark } from "../components/marks";
import { saveProfile, type Saved } from "./actions";
import { useToast } from "../components/toast";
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
 * The links are handles, not addresses. Somebody pastes their profile URL, we
 * keep the part that identifies them, and the surface builds the link. Storing
 * what was pasted would let the same account arrive as x.com/ada and
 * twitter.com/ada and appear to be two people.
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
      className="grid gap-6"
    >
      <div className="grid gap-6 sm:grid-cols-2">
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
      </div>

      {/*
        Read only, and not part of the save.

        It is the address the account was created with and it is changed where
        it lives, which is the provider you sign in through. A box here that
        looked editable would be a promise this form cannot keep, and the
        version of it that could keep the promise was a second form with its own
        confirmation flow sitting under a heading of its own, which is a lot of
        page for something almost nobody does.
      */}
      <label className="grid gap-1.5">
        <span className="text-[0.875rem] font-semibold text-ink">Email</span>

        <input
          value={email ?? "no address on this account"}
          readOnly
          aria-readonly
          tabIndex={-1}
          className="h-11 cursor-default bg-paper-sunk px-3.5 text-[1rem] text-ink-soft rounded-[0.875rem] ring-1 ring-inset ring-ink/80 outline-none"
        />
      </label>

      <label className="grid gap-1.5">
        <span className="text-[0.875rem] font-semibold text-ink">Bio</span>

        <textarea
          name="bio"
          defaultValue={profile.bio ?? ""}
          rows={3}
          maxLength={500}
          placeholder="What you build, in a sentence."
          className="resize-y bg-paper p-3 text-[1rem] leading-relaxed text-ink rounded-[0.875rem] ring-1 ring-inset ring-ink/80 outline-none transition-shadow duration-150 ease-settle focus:ring-2 focus:ring-ink"
        />
      </label>

      {/* A list for the country, and the cities of that country to choose
          from once it is picked.

          The country is picked because it is stored as a code and read back as
          a name, and free text would put Turkey, Türkiye and TR in three rows
          that no query could ever bring together. */}
      <div className="grid gap-6 sm:grid-cols-2">
        <label className="grid gap-1.5">
          <span className="text-[0.875rem] font-semibold text-ink">Country</span>

          <select
            name="country"
            value={country}
            onChange={(event) => setCountry(event.target.value)}
            className="h-11 appearance-none bg-paper bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2016%2016%22%20fill%3D%22none%22%20stroke%3D%22%23a8a29c%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22m4%206%204%204%204-4%22/%3E%3C/svg%3E')] bg-[length:1rem] bg-[right_0.875rem_center] bg-no-repeat pl-3.5 pr-10 text-[1rem] text-ink rounded-[0.875rem] ring-1 ring-inset ring-ink/80 outline-none transition-shadow duration-150 ease-settle focus:ring-2 focus:ring-ink"
          >
            <option value="">Not saying</option>

            {countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
        </label>

        <CityPicker key={country} country={country} initial={country === (profile.country ?? "") ? profile.city ?? "" : ""} />
      </div>

      <div className="grid gap-6 sm:grid-cols-3">
        <Field
          name="github"
          label="GitHub"
          defaultValue={profile.github ?? ""}
          placeholder="ada"
          icon={<Mark where="github" />}
        />

        <Field
          name="x"
          label="X"
          defaultValue={profile.x ?? ""}
          placeholder="ada"
          icon={<Mark where="x" className="size-[0.9375rem]" />}
        />

        <Field
          name="linkedin"
          label="LinkedIn"
          defaultValue={profile.linkedin ?? ""}
          placeholder="https://linkedin.com/in/ada"
          icon={<Mark where="linkedin" />}
        />
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <CommitButton type="submit" disabled={saving}>
          {saving ? "Saving" : creating ? "Create account" : "Save profile"}
        </CommitButton>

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

/**
 * The cities of the chosen country, largest first, to pick from or type.
 *
 * A list the box suggests from rather than a closed select: a large country
 * has thousands of towns, and typing three letters finds one faster than
 * scrolling to it. The list arrives only when a country is chosen, so nobody
 * downloads every city in the world to fill in one.
 */
function CityPicker({ country, initial }: { country: string; initial: string }) {
  const [cities, setCities] = useState<string[]>([]);
  const id = `cities-${country || "none"}`;

  useEffect(() => {
    if (country === "") {
      return;
    }

    let alive = true;

    void fetch(`/api/cities?country=${country}`)
      .then((answer) => (answer.ok ? (answer.json() as Promise<string[]>) : []))
      .then((names) => {
        if (alive) {
          setCities(names);
        }
      })
      .catch(() => undefined);

    return () => {
      alive = false;
    };
  }, [country]);

  return (
    <label className="grid gap-1.5">
      <span className="text-[0.875rem] font-semibold text-ink">City</span>

      <div className="flex h-11 items-center gap-2.5 bg-paper px-3.5 rounded-[0.875rem] ring-1 ring-inset ring-ink/80 transition-shadow duration-150 ease-settle focus-within:ring-2 focus-within:ring-ink">
        <input
          name="city"
          list={id}
          defaultValue={initial}
          disabled={country === ""}
          placeholder={country === "" ? "Choose a country first" : "Search for your city"}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-[1rem] text-ink outline-none disabled:cursor-not-allowed"
        />
      </div>

      <datalist id={id}>
        {cities.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </label>
  );
}

function Field({
  name,
  label,
  defaultValue,
  placeholder,
  icon,
}: {
  name: string;
  label: string;
  defaultValue: string;
  placeholder?: string;
  /** Sits inside the box, so the mark reads as belonging to what is typed. */
  icon?: ReactNode;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.875rem] font-semibold text-ink">{label}</span>

      {/* The ring is on the wrapper rather than the input, so a mark inside the
          box is inside the frame that lights up on focus rather than beside a
          second one. */}
      <div className="flex h-11 items-center gap-2.5 bg-paper px-3.5 rounded-[0.875rem] ring-1 ring-inset ring-ink/80 transition-shadow duration-150 ease-settle focus-within:ring-2 focus-within:ring-ink">
        {icon !== undefined && <span className="grid w-4 place-items-center">{icon}</span>}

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
