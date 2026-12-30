import { SITE } from "./site";

/**
 * The letter an applicant gets when they may create their hackathon.
 *
 * Laid out with inline styles and one table, because that is the subset of HTML
 * every mail client agrees on. The plain text beside it carries the same words
 * for the clients that show no HTML at all.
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

  const paragraph = "margin:0 0 20px;font-size:16px;line-height:1.6;color:#1a1814";

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:32px 16px;background:#f4f3ef;font-family:Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;border:1px solid #e3e1da"><tr><td style="padding:36px 32px">
<p style="margin:0 0 28px;font-size:20px;font-weight:bold;color:#1a1814">StelHacks</p>
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#1a1814">Your application has been approved</h1>
<p style="${paragraph}">Dear Organizer,</p>
<p style="${paragraph}">${opening}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:#f4f3ef;border-radius:12px"><tr><td style="padding:18px 20px">
<p style="margin:0;font-size:18px;font-weight:bold;color:#1a1814">${escaped(event)}</p>
<p style="margin:6px 0 0;font-size:14px;line-height:1.5;color:#5c5850">${escaped(when)}</p>
</td></tr></table>
${note.length === 0 ? "" : `<p style="${paragraph}">${escaped(note).replace(/\n/g, "<br>")}</p>`}
<p style="${paragraph}">${next}</p>
<p style="margin:0 0 28px"><a href="${link}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#1a1814;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">Create your hackathon</a></p>
<p style="margin:0;font-size:16px;line-height:1.6;color:#1a1814">Kind regards,<br>The StelHacks Team</p>
</td></tr></table>
</td></tr></table>
</body>
</html>`;

  return { subject: `Your hackathon ${event} has been approved`, body, html };
}

/* The name and the note were typed by people, and a mail client renders tags. */
function escaped(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
