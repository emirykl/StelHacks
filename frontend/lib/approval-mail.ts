import { letter } from "./letter";
import { SITE } from "./site";

/**
 * The letter an applicant gets when they may create their hackathon.
 *
 * The plain text beside the HTML carries the same words, for the clients that
 * show no HTML at all.
 */
export function approvalMail({
  event,
  dates,
  note,
}: {
  event: string;
  /** The window as the application stored it. */
  dates: string;
  /** What the reviewer added, or empty. */
  note: string;
}): { subject: string; body: string; html: string } {
  const link = `${SITE}/create`;
  const when = dates.replace(" – ", " to ");
  const opening = "We are pleased to inform you that your application to organize a hackathon on StelHacks has been approved.";
  const next = "You may now create your hackathon using the link below. Please sign in with the same account you used to apply.";

  const body = [
    "Dear Organizer,",
    "",
    opening,
    "",
    `Hackathon: ${event}`,
    `Dates: ${when}`,
    ...(note.length === 0 ? [] : ["", note]),
    "",
    next,
    link,
    "",
    "Kind regards,",
    "The StelHacks Team",
  ].join("\n");

  const html = letter({
    title: "Your application has been approved",
    greeting: "Dear Organizer,",
    opening,
    card: { name: event, detail: when },
    after: [...(note.length === 0 ? [] : [note]), next],
    button: { label: "Create your hackathon", href: link },
  });

  return { subject: `Your hackathon ${event} has been approved`, body, html };
}
