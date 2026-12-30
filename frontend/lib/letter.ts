/**
 * The one layout every letter we send is set in.
 *
 * Inline styles and tables, because that is the subset of HTML every mail
 * client agrees on. Everything passed in is escaped here: names and notes were
 * typed by people, and must not become markup in a letter under our name.
 */
export function letter({
  title,
  greeting,
  opening,
  card,
  after,
  button,
}: {
  title: string;
  greeting: string;
  opening: string;
  /** What the letter is about, set apart so it is seen before it is read. */
  card: { name: string; detail: string };
  after: string[];
  button: { label: string; href: string };
}): string {
  const paragraph = "margin:0 0 20px;font-size:16px;line-height:1.6;color:#1a1814";

  return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:32px 16px;background:#f4f3ef;font-family:Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;border:1px solid #e3e1da"><tr><td style="padding:36px 32px">
<p style="margin:0 0 28px;font-size:20px;font-weight:bold;color:#1a1814">StelHacks</p>
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#1a1814">${escaped(title)}</h1>
<p style="${paragraph}">${escaped(greeting)}</p>
<p style="${paragraph}">${escaped(opening)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:#f4f3ef;border-radius:12px"><tr><td style="padding:18px 20px">
<p style="margin:0;font-size:18px;font-weight:bold;color:#1a1814">${escaped(card.name)}</p>
<p style="margin:6px 0 0;font-size:14px;line-height:1.5;color:#5c5850">${escaped(card.detail)}</p>
</td></tr></table>
${after.map((one) => `<p style="${paragraph}">${escaped(one).replace(/\n/g, "<br>")}</p>`).join("\n")}
<p style="margin:0 0 28px"><a href="${escaped(button.href)}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#1a1814;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">${escaped(button.label)}</a></p>
<p style="margin:0;font-size:16px;line-height:1.6;color:#1a1814">Kind regards,<br>The StelHacks Team</p>
</td></tr></table>
</td></tr></table>
</body>
</html>`;
}

function escaped(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
