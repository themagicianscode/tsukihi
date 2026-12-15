/**
 * A calendar date in ISO 8601 form, `YYYY-MM-DD`, proleptic Gregorian.
 *
 * Branded so that a plain string can't be passed where a validated date is
 * expected: the only way to get one is through {@link parseDate}.
 */
export type ISODate = string & { readonly __brand: "ISODate" };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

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
 * (such as `2026-02-30`). Years 0001 to 9999 are accepted.
 */
export function parseDate(input: string): ISODate | null {
  const match = ISO_DATE.exec(input);
  if (match === null) return null;
  const [, y, m, d] = match;
  if (y === undefined || m === undefined || d === undefined) return null;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  if (day > daysInMonth(year, month)) return null;
  return input as ISODate;
}
