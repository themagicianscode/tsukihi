import { compareDates, weekday, type ISODate, type Weekday } from "./date.ts";

export type Frequency = "daily" | "weekly" | "monthly" | "yearly";

/**
 * How an event repeats, as an RFC 5545 RRULE. The start is the first time.
 * A monthly event on the 31st skips shorter months, and a yearly event on
 * 29 February skips other years, as RFC 5545 requires.
 */
export interface Recurrence {
    readonly frequency: Frequency;
    /** Every `interval` days, weeks, months or years: a whole number from 1 to 999. Default 1. */
    readonly interval?: number;
    /** Weekly only: the days it happens on. Must include the start's weekday. Default: that day. */
    readonly weekdays?: readonly Weekday[];
    /** How many times it happens, the start included: 1 to 9999. Not with `until`. */
    readonly count?: number;
    /** The last day it can happen, included. Not with `count`. */
    readonly until?: ISODate;
}

/** RFC 5545 weekday codes, Monday first, as `Weekday` numbers them. */
export const RRULE_DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
const DAY_MS = 86_400_000;
// Longest time one step can take: a monthly 31st skips up to two months, a
// yearly 29 February up to eight years (2096 to 2104).
const STEP_DAYS: Readonly<Record<Frequency, number>> = {
    daily: 1,
    weekly: 7,
    monthly: 62,
    yearly: 8 * 366,
};

/** Whether `repeat` is well formed for an event that starts on `start`. */
export function recurrenceOk(repeat: Recurrence, start: ISODate): boolean {
    const { interval = 1, count, until, weekdays } = repeat;
    if (!wholeIn(interval, 1, 999)) return false;
    if (count !== undefined && (until !== undefined || !wholeIn(count, 1, 9999))) return false;
    if (until !== undefined && compareDates(until, start) < 0) return false;
    if (weekdays === undefined) return true;
    return repeat.frequency === "weekly" && weekdays.includes(weekday(start));
}

/**
 * The RRULE line. `until` is the UNTIL value as written: a date for all-day
 * events, a UTC stamp for timed ones (RFC 5545 needs UTC next to a TZID).
 */
export function rruleLine(repeat: Recurrence, until: string | null): string {
    const parts = [`FREQ=${repeat.frequency.toUpperCase()}`];
    if ((repeat.interval ?? 1) > 1) parts.push(`INTERVAL=${repeat.interval}`);
    if (repeat.weekdays !== undefined) parts.push(`BYDAY=${byDay(repeat.weekdays)}`);
    if (repeat.count !== undefined) parts.push(`COUNT=${repeat.count}`);
    if (until !== null) parts.push(`UNTIL=${until}`);
    return `RRULE:${parts.join(";")}`;
}

/**
 * A moment after the last time, for the VTIMEZONE to cover: a year past
 * `until` (the last start, epoch ms), a generous bound for `count`, or `null`
 * when open-ended.
 */
export function horizon(repeat: Recurrence, start: number, until: number | null): number | null {
    if (until !== null) return until + 366 * DAY_MS;
    if (repeat.count === undefined) return null;
    const interval = repeat.interval ?? 1;
    // A monthly step of whole years can land on February only, like a yearly one.
    const yearly = repeat.frequency === "monthly" && interval % 12 === 0;
    const stepDays = yearly
        ? STEP_DAYS.yearly * (interval / 12)
        : STEP_DAYS[repeat.frequency] * interval;
    return start + (repeat.count * stepDays + 366) * DAY_MS;
}

function byDay(weekdays: readonly Weekday[]): string {
    return [...new Set(weekdays)]
        .sort((a, b) => a - b)
        .map((day) => RRULE_DAYS[day - 1])
        .join(",");
}

function wholeIn(n: number, min: number, max: number): boolean {
    return Number.isInteger(n) && n >= min && n <= max;
}
