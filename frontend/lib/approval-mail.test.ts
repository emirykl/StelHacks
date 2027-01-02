import { describe, expect, it } from "vitest";

import { approvalMail, refusalMail } from "./approval-mail";

describe("the approval letter", () => {
  const letter = approvalMail({
    event: "Build & <b>Win</b>",
    dates: "12 March 2027 10:00 – 14 March 2027 18:00 (GMT+3)",
    note: "",
  });

  /* The link is the whole point of the letter, so neither version may lose it. */
  it("names the hackathon and links to creating it in both versions", () => {
    for (const version of [letter.body, letter.html]) {
      expect(version).toContain("https://stelhacks.xyz/create");
      expect(version).toContain("12 March 2027 10:00 to 14 March 2027 18:00");
    }

    expect(letter.body).toContain("Build & <b>Win</b>");
  });

  /* An applicant names their own event, and that name must not become markup in
     a letter sent under our name. */
  it("prints a typed name as text rather than as markup", () => {
    expect(letter.html).toContain("Build &amp; &lt;b&gt;Win&lt;/b&gt;");
    expect(letter.html).not.toContain("<b>Win");
  });
});

describe("the refusal letter", () => {
  /* A refusal without its reason leaves somebody with nothing to change. */
  it("carries the reviewer's words and the way to apply again in both versions", () => {
    const letter = refusalMail({ event: "Acme Hack", dates: "March", note: "The prize is too small." });

    for (const version of [letter.body, letter.html]) {
      expect(version).toContain("The prize is too small.");
      expect(version).toContain("https://stelhacks.xyz/organize");
    }
  });
});
