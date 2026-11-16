import { PRIZE_ASSETS } from "./money";

/**
 * The code an asset contract is known by, when it is one this product offers.
 *
 * Read from the same table the create wizard picks from, so a prize and the
 * form that set it cannot disagree. An address that is not on that list is
 * shown as an address rather than guessed at.
 */
export function codeFor(assetContract: string | null): string | null {
  return PRIZE_ASSETS.find((choice) => choice.contract === assetContract)?.code ?? null;
}

/**
 * Stroops as the decimal string the ledger reads back.
 *
 * Built from the integer rather than divided, because dividing is where a value
 * that has to survive a round trip stops being exact. Seven places is what
 * every Stellar asset holds.
 */
export function amountOf(stroops: bigint): string {
  const negative = stroops < BigInt(0);
  const digits = (negative ? -stroops : stroops).toString().padStart(8, "0");
  const whole = digits.slice(0, -7);
  const fraction = digits.slice(-7).replace(/0+$/, "");

  return `${negative ? "-" : ""}${whole}${fraction.length > 0 ? `.${fraction}` : ""}`;
}

