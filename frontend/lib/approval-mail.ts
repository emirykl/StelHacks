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
  const next = "Everything you filled in is ready. Please open the link below, sign in with the account you used to apply, connect your wallet and confirm. Your hackathon will then be created.";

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

/** The letter for an application that was turned down. The reviewer's words are its point. */
export function refusalMail({ event, dates, note }: { event: string; dates: string; note: string }): {
  subject: string;
  body: string;
  html: string;
} {
  const link = `${SITE}/organize`;
  const opening = "Thank you for applying to organize a hackathon on StelHacks. We are unable to approve your application at this time.";
  const next = "You may change your application and send it again at any time.";

  return {
    subject: `About your application for ${event}`,
    body: ["Dear Organizer,", "", opening, "", `Hackathon: ${event}`, "", note, "", next, link, "", "Kind regards,", "The StelHacks Team"].join("\n"),
    html: letter({
      title: "About your application",
      greeting: "Dear Organizer,",
      opening,
      card: { name: event, detail: dates.replace(" – ", " to ") },
      after: [note, next],
      button: { label: "Open your application", href: link },
    }),
  };
}
