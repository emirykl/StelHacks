/**
 * Whether what somebody typed into a link field is a link anybody can open.
 *
 * Judges follow these to decide a score, and the submission is signed and
 * hashed with them inside, so a word typed where a URL belongs is an entry
 * whose deliverables cannot be reached and whose record cannot be corrected.
 * Only the shape is checked: a web scheme and a host with a dot in it. Whether
 * the page is there is something the judges find out, not the form.
 */
export function looksLikeLink(typed: string): boolean {
  let url: URL;

  try {
    url = new URL(typed.trim());
  } catch {
    return false;
  }

  return (
    (url.protocol === "https:" || url.protocol === "http:") &&
    /^[^.\s]+(\.[^.\s]+)+$/.test(url.hostname)
  );
}
