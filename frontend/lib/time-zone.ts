/**
 * The clock a reader keeps, taken from the country on their profile.
 *
 * Deadlines are stored and enforced as ledger seconds, and the page used to
 * print them in UTC so that nobody had to reconcile two versions of one
 * moment. That left a participant in Istanbul doing the arithmetic for every
 * line of the timeline. Their profile already says where they are, so the
 * conversion is done once here and the label says which clock it is.
 *
 * A country with one zone is that zone. A country with several has no right
 * answer from the country alone, so the one most of its people live in is
 * used and named in the label; the city is not mapped, because a city list
 * with zones would be a second three hundred kilobyte table for the countries
 * that span more than one.
 */

/* Where most people in a country that spans several zones actually live. The
   runtime lists a country's zones alphabetically, which put the United States
   on Adak. */
const MOST_PEOPLE: Record<string, string> = {
  US: "America/New_York",
  CA: "America/Toronto",
  BR: "America/Sao_Paulo",
  MX: "America/Mexico_City",
  AR: "America/Argentina/Buenos_Aires",
  CL: "America/Santiago",
  RU: "Europe/Moscow",
  AU: "Australia/Sydney",
  NZ: "Pacific/Auckland",
  CN: "Asia/Shanghai",
  ID: "Asia/Jakarta",
  KZ: "Asia/Almaty",
  MN: "Asia/Ulaanbaatar",
  UA: "Europe/Kyiv",
  ES: "Europe/Madrid",
  PT: "Europe/Lisbon",
  DE: "Europe/Berlin",
  MY: "Asia/Kuala_Lumpur",
  CD: "Africa/Kinshasa",
  EC: "America/Guayaquil",
  GL: "America/Nuuk",
  PF: "Pacific/Tahiti",
  FM: "Pacific/Pohnpei",
  KI: "Pacific/Tarawa",
  PG: "Pacific/Port_Moresby",
  UZ: "Asia/Tashkent",
  CY: "Asia/Nicosia",
  PS: "Asia/Gaza",
};

type WithZones = Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] };

/** The zone a reader in this country reads deadlines in, or null for UTC. */
export function zoneOf(country: string | null): string | null {
  if (country === null || !/^[A-Z]{2}$/.test(country)) {
    return null;
  }

  if (MOST_PEOPLE[country] !== undefined) {
    return MOST_PEOPLE[country];
  }

  try {
    const locale = new Intl.Locale(`und-${country}`) as WithZones;
    const zones = locale.getTimeZones?.() ?? locale.timeZones ?? [];

    return zones[0] ?? null;
  } catch {
    return null;
  }
}

/** The zone's offset at a given moment, as "GMT+3". Daylight saving moves it. */
export function offsetOf(zone: string | null, at: number = Date.now() / 1000): string {
  if (zone === null) {
    return "UTC";
  }

  const part = new Intl.DateTimeFormat("en-GB", { timeZone: zone, timeZoneName: "shortOffset" })
    .formatToParts(new Date(at * 1000))
    .find((one) => one.type === "timeZoneName");

  return part?.value ?? "UTC";
}

/** The calendar fields of a moment on the reader's clock. */
export function fieldsAt(
  at: number,
  zone: string | null,
): { year: number; month: number; day: number; hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone ?? "UTC",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(at * 1000));

  const field = (type: string) => Number(parts.find((one) => one.type === type)?.value ?? 0);

  return {
    year: field("year"),
    month: field("month"),
    day: field("day"),
    hour: field("hour"),
    minute: field("minute"),
  };
}

/**
 * The moment a wall clock in a zone reads "2027-03-12T10:00", in seconds.
 *
 * Asked twice, because the offset depends on the moment being looked for: the
 * first answer is close enough to be on the right side of a clock change.
 */
export function momentIn(local: string, zone: string): number {
  const face = Date.parse(`${local}:00Z`) / 1000;
  const ahead = (at: number) => {
    const read = fieldsAt(at, zone);

    return Date.UTC(read.year, read.month - 1, read.day, read.hour, read.minute) / 1000 - at;
  };

  return face - ahead(face - ahead(face));
}

/** Whether the runtime knows a zone by this name. */
export function isZone(zone: string): boolean {
  try {
    return zone.length > 0 && new Intl.DateTimeFormat("en-GB", { timeZone: zone }) !== null;
  } catch {
    return false;
  }
}
