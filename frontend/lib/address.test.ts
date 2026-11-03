import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";

import { isAccountAddress } from "./address";

describe("isAccountAddress", () => {
  /** Without it a hand written checksum could disagree with the SDK's and every real address would read as invalid. */
  it("accepts every address the sdk generates", () => {
    for (let i = 0; i < 50; i += 1) {
      expect(isAccountAddress(Keypair.random().publicKey())).toBe(true);
    }
  });

  /** Without it one mistyped character in a judge's address would pass and freeze an unusable judge into the rules. */
  it("refuses an address with a single character changed", () => {
    const address = Keypair.random().publicKey();
    const last = address.at(-1) === "A" ? "B" : "A";

    expect(isAccountAddress(address.slice(0, -1) + last)).toBe(false);
  });

  /** Without it a contract or a secret key could be named as a judge. */
  it("refuses keys of another kind", () => {
    const keys = Keypair.random();

    expect(isAccountAddress(keys.secret())).toBe(false);
    expect(isAccountAddress("CA3D5KRYM6CB7OWQ6TWYRR3Z4T7GNZLKERYNZGGA5SOAOPIFY6YQGAXE")).toBe(false);
    expect(isAccountAddress("")).toBe(false);
  });
});
