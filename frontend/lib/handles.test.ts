import { describe, expect, it } from "vitest";

import { handleFrom, linkedinAddress } from "./handles";
import { SHAPES } from "./profile";

describe("what somebody puts in a link box", () => {
  /* The box used to refuse a pasted link and a reader could not tell which of
     the two it wanted. */
  it("reads a username, an @username and a pasted link as the same account", () => {
    for (const typed of ["ada", "@ada", "https://github.com/ada", "github.com/ada/", "https://www.github.com/ada?tab=repositories"]) {
      expect(handleFrom("github", typed)).toBe("ada");
    }

    for (const typed of ["ada_dev", "@ada_dev", "https://x.com/ada_dev", "twitter.com/ada_dev?s=21"]) {
      expect(handleFrom("x", typed)).toBe("ada_dev");
    }
  });

  it("stores a LinkedIn username as an address the profile check accepts", () => {
    for (const typed of ["ada", "https://linkedin.com/in/ada/", "https://tr.linkedin.com/in/ada?x=1"]) {
      expect(linkedinAddress(typed)).toBe("https://www.linkedin.com/in/ada");
    }

    expect(SHAPES.linkedin.test(linkedinAddress("ada"))).toBe(true);
  });

  /* Somebody whose saved link is a company page must not have it rewritten
     into a person who does not exist. */
  it("leaves a company page and an empty box alone", () => {
    const company = "https://www.linkedin.com/company/acme";

    expect(linkedinAddress(company)).toBe(company);
    expect(linkedinAddress("  ")).toBe("");
  });
});
