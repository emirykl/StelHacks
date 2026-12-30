/**
 * The account behind whatever somebody put in a link box.
 *
 * People paste an address, type a name, or type a name with an @ in front, and
 * all three mean the same account. The boxes accept any of them and keep the
 * part that identifies the person, so nobody has to guess which one was meant.
 */

export type Site = "github" | "x" | "linkedin";

const ADDRESS: Record<Site, RegExp> = {
  github: /^(?:https?:\/\/)?(?:www\.)?github\.com\//i,
  x: /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\//i,
  linkedin: /^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\//i,
};

/** The username on its own, from a username, an @username or a pasted link. */
export function handleFrom(site: Site, typed: string): string {
  const said = typed.trim();

  /* A LinkedIn address that is not a person's, a company page say, has no
     username to take out of it. It is left whole for the check to judge. */
  if (site === "linkedin" && /linkedin\.com\//i.test(said) && !ADDRESS.linkedin.test(said)) {
    return said;
  }

  return said.replace(ADDRESS[site], "").replace(/^@/, "").replace(/[/?#].*$/, "");
}

/** The address a LinkedIn answer is stored as, which is what the column holds. */
export function linkedinAddress(typed: string): string {
  const handle = handleFrom("linkedin", typed);

  return handle.length === 0 || /linkedin\.com\//i.test(handle)
    ? handle
    : `https://www.linkedin.com/in/${handle}`;
}
