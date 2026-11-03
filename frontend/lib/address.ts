/**
 * Whether a string is a Stellar account address, checksum included.
 *
 * Written out rather than through the SDK's `StrKey`, which would pull the
 * whole of `stellar-sdk/base` into the create form to answer a question asked
 * on every keystroke. Length and alphabet alone would pass an address with one
 * character mistyped, and a judge set to that address is a judge nobody can
 * sign as, frozen into the rules for the life of the event.
 */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/* The version byte strkey puts in front of an ed25519 public key: 6 << 3. */
const ACCOUNT_VERSION = 0x30;

export function isAccountAddress(value: string): boolean {
  if (!/^G[A-Z2-7]{55}$/.test(value)) {
    return false;
  }

  const bytes = base32(value);

  /* Version, thirty two bytes of key, two bytes of checksum. */
  if (bytes.length !== 35 || bytes[0] !== ACCOUNT_VERSION) {
    return false;
  }

  const body = bytes.subarray(0, 33);
  const sum = crc16(body);

  /* The checksum is stored little endian. */
  return bytes[33] === (sum & 0xff) && bytes[34] === sum >> 8;
}

function base32(text: string): Uint8Array {
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;

  for (const char of text) {
    buffer = (buffer << 5) | ALPHABET.indexOf(char);
    bits += 5;

    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }

  return Uint8Array.from(out);
}

/* CRC16 XModem, which is what strkey checksums with. */
function crc16(bytes: Uint8Array): number {
  let crc = 0;

  for (const byte of bytes) {
    crc ^= byte << 8;

    for (let i = 0; i < 8; i += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }

  return crc;
}
