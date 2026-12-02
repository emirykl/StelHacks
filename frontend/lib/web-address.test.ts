import { describe, expect, it } from "vitest";

import { looksLikeLink } from "./web-address";

describe("telling a link from a word typed where one belongs", () => {
  it("takes an ordinary repository address", () => {
    expect(looksLikeLink("https://github.com/stellar/soroban-examples")).toBe(true);
  });

  it("takes a video link with a query", () => {
    expect(looksLikeLink("https://www.youtube.com/watch?v=abc123")).toBe(true);
  });

  /** The entry that prompted this: three fields of keyboard noise, accepted. */
  it("refuses a bare word", () => {
    expect(looksLikeLink("ghjkl")).toBe(false);
  });

  it("refuses a host with no dot in it", () => {
    expect(looksLikeLink("https://ghjkl")).toBe(false);
  });

  it("refuses a scheme a browser will not open as a page", () => {
    expect(looksLikeLink("javascript:alert(1)")).toBe(false);
  });

  it("refuses an address with the scheme left off", () => {
    expect(looksLikeLink("github.com/stellar")).toBe(false);
  });
});
