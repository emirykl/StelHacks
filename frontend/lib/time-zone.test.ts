import { describe, expect, it } from "vitest";

import { fieldsAt, offsetOf, zoneOf } from "./time-zone";

describe("reading a deadline on the reader's own clock", () => {
  it("puts somebody in Türkiye on Istanbul time", () => {
    expect(zoneOf("TR")).toBe("Europe/Istanbul");
    expect(offsetOf("Europe/Istanbul")).toBe("GMT+3");
  });

  /** Alphabetical order put the whole United States on Adak. */
  it("puts a country with several zones where most of its people live", () => {
    expect(zoneOf("US")).toBe("America/New_York");
  });

  it("falls back to UTC with no country", () => {
    expect(zoneOf(null)).toBeNull();
    expect(offsetOf(null)).toBe("UTC");
  });

  /** 22:30 UTC on 2 December is half past one the next morning in Istanbul. */
  it("moves the date as well as the hour", () => {
    const at = Date.UTC(2026, 11, 2, 22, 30) / 1000;

    expect(fieldsAt(at, "Europe/Istanbul")).toMatchObject({ day: 3, hour: 1, minute: 30 });
    expect(fieldsAt(at, null)).toMatchObject({ day: 2, hour: 22, minute: 30 });
  });
});
