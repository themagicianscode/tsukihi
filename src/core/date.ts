import { unchecked, type ISODate, type Weekday } from "./brand.ts";

export type { ISODate, Weekday } from "./brand.ts";

/** Year, month (1 to 12) and day (1 to 31) of a date. */
export interface DateParts {
    readonly year: number;
    readonly month: number;
    readonly day: number;
}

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
    return unchecked.date(`${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`);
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
    return epoch().until(Temporal.PlainDate.from(date)).days;
}

/** The date for a day number, or `null` outside years 0001 to 9999. */
export function fromDayNumber(dayNumber: number): ISODate | null {
    // A safe bound well past year 9999 either way, so `add` never throws.
    // Stryker disable next-line EqualityOperator: 3,000,000 days from 1970 go past years 0001 to 9999, so the result is null both ways.
    if (!Number.isInteger(dayNumber) || Math.abs(dayNumber) > 3_000_000) return null;
    return fromPlain(epoch().add({ days: dayNumber }));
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
    // Stryker disable next-line EqualityOperator: 120,000 months from any valid date go past year 9999, so the result is null both ways.
    if (!Number.isInteger(months) || Math.abs(months) > 120_000) return null;
    return fromPlain(Temporal.PlainDate.from(date).add({ months }));
}

/** Negative if `a` is before `b`, 0 if equal, positive if after. */
export function compareDates(a: ISODate, b: ISODate): number {
    // ISO dates with four-digit years sort correctly as strings.
    if (a === b) return 0;
    return a < b ? -1 : 1;
}

/** Whole days from `a` to `b` (positive when `b` is later). */
export function daysBetween(a: ISODate, b: ISODate): number {
    return toDayNumber(b) - toDayNumber(a);
}

/** ISO weekday of a date: 1 = Monday ... 7 = Sunday. */
export function weekday(date: ISODate): Weekday {
    return unchecked.weekday(Temporal.PlainDate.from(date).dayOfWeek);
}

/** Days from the start of the date's week (0 to 6), for weeks that start on `weekStart`. */
export function daysFromWeekStart(date: ISODate, weekStart: Weekday): number {
    return (weekday(date) - weekStart + 7) % 7;
}

/** First day of the date's month. */
export function startOfMonth(date: ISODate): ISODate {
    return unchecked.date(`${date.slice(0, 8)}01`);
}

/** Zero-pads a whole number to `width` digits. */
export function pad(value: number, width: number): string {
    return String(value).padStart(width, "0");
}

// Built on each call, not when the module loads: importing the core must
// not throw on an engine without Temporal, so the component can check first.
function epoch(): Temporal.PlainDate {
    return new Temporal.PlainDate(1970, 1, 1);
}

/** The ISO date for a Temporal date, or `null` outside years 0001 to 9999. */
function fromPlain({ year, month, day }: Temporal.PlainDate): ISODate | null {
    return fromParts({ year, month, day });
}
