/**
 * A calendar date in ISO 8601 form, `YYYY-MM-DD`, proleptic Gregorian,
 * years 0001 to 9999.
 *
 * Branded so that a plain string can't be passed where a validated date is
 * expected: the only ways to get one are {@link parseDate} and the
 * functions in this module that return one.
 */
export type ISODate = string & { readonly __brand: "ISODate" };

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Year, month (1 to 12) and day (1 to 31) of a date. */
export interface DateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** First and last day numbers that fit in years 0001 to 9999. */
const MIN_DAY = daysFromCivil(1, 1, 1);
const MAX_DAY = daysFromCivil(9999, 12, 31);

/** Whether `year` is a leap year in the Gregorian calendar. */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Number of days in `month` (1 to 12) of `year`. */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/**
 * Validates a `YYYY-MM-DD` string and returns it as an {@link ISODate},
 * or `null` when it is malformed or names a day that doesn't exist
 * (such as `2026-02-30`).
 */
export function parseDate(input: string): ISODate | null {
  const match = ISO_DATE.exec(input);
  if (match === null) return null;
  const [, y, m, d] = match;
  if (y === undefined || m === undefined || d === undefined) return null;
  return fromParts({ year: Number(y), month: Number(m), day: Number(d) });
}

/** Builds a date from its parts, or `null` when the day doesn't exist. */
export function fromParts(parts: DateParts): ISODate | null {
  const { year, month, day } = parts;
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1) return null;
  if (day > daysInMonth(year, month)) return null;
  // The one place a string becomes an ISODate: every field was validated above.
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}` as ISODate;
}

/** Splits a date into year, month and day. */
export function toParts(date: ISODate): DateParts {
  return {
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)),
    day: Number(date.slice(8, 10)),
  };
}

/** Days since 1970-01-01 (negative before it). Useful for differences. */
export function toDayNumber(date: ISODate): number {
  const { year, month, day } = toParts(date);
  return daysFromCivil(year, month, day);
}

/** The date for a day number, or `null` outside years 0001 to 9999. */
export function fromDayNumber(dayNumber: number): ISODate | null {
  if (!Number.isInteger(dayNumber) || dayNumber < MIN_DAY || dayNumber > MAX_DAY) return null;
  return fromParts(civilFromDays(dayNumber));
}

/** Adds (or with a negative count, subtracts) whole days. `null` if out of range. */
export function addDays(date: ISODate, days: number): ISODate | null {
  return fromDayNumber(toDayNumber(date) + days);
}

/**
 * Adds whole months, clamping the day to the target month's length, so
 * 2026-01-31 plus one month is 2026-02-28. `null` if out of range.
 */
export function addMonths(date: ISODate, months: number): ISODate | null {
  if (!Number.isInteger(months)) return null;
  const { year, month, day } = toParts(date);
  const index = year * 12 + (month - 1) + months;
  const y = Math.floor(index / 12);
  const m = index - y * 12 + 1;
  if (y < 1 || y > 9999) return null;
  return fromParts({ year: y, month: m, day: Math.min(day, daysInMonth(y, m)) });
}

/** Negative if `a` is before `b`, 0 if equal, positive if after. */
export function compareDates(a: ISODate, b: ISODate): number {
  // ISO dates with four-digit years sort correctly as strings.
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Whole days from `a` to `b` (positive when `b` is later). */
export function daysBetween(a: ISODate, b: ISODate): number {
  return toDayNumber(b) - toDayNumber(a);
}

/** ISO weekday of a date: 1 = Monday ... 7 = Sunday. */
export function weekday(date: ISODate): Weekday {
  // 1970-01-01 was a Thursday (4).
  const w = (((toDayNumber(date) + 3) % 7) + 7) % 7;
  return (w + 1) as Weekday;
}

/** First day of the date's month. */
export function startOfMonth(date: ISODate): ISODate {
  return `${date.slice(0, 8)}01` as ISODate;
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, "0");
}

// Calendar arithmetic after Howard Hinnant's "days_from_civil" and
// "civil_from_days" (http://howardhinnant.github.io/date_algorithms.html).
// Pure integer math, so it works for every year without touching Date.
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(days: number): DateParts {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  return { year, month, day };
}
