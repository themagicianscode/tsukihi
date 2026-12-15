/**
 * The only file allowed to turn plain values into branded types.
 *
 * Every function here trusts its caller: call it only after the value was
 * validated, or when it comes from arithmetic on values that already were.
 * `scripts/lint.js` rejects `as` casts everywhere else in src/, so all
 * unchecked conversions can be reviewed in this one place.
 */

/** A calendar date, `YYYY-MM-DD`, years 0001 to 9999. */
export type ISODate = string & { readonly __brand: "ISODate" };

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** An IANA time zone name the engine's tz database knows, such as `Europe/Warsaw`. */
export type TimeZone = string & { readonly __brand: "TimeZone" };

/** A wall-clock time, `HH:MM` or `HH:MM:SS`, 24-hour. */
export type WallTime = string & { readonly __brand: "WallTime" };

/** An exact moment: whole milliseconds since 1970-01-01T00:00:00Z. */
export type Instant = number & { readonly __brand: "Instant" };

/** A span of whole days, both ends included, that never ends before it starts. */
export type DateRange = { readonly start: ISODate; readonly end: ISODate } & {
    readonly __brand: "DateRange";
};

export const unchecked = {
    date: (value: string): ISODate => value as ISODate,
    weekday: (value: number): Weekday => value as Weekday,
    timeZone: (value: string): TimeZone => value as TimeZone,
    wallTime: (value: string): WallTime => value as WallTime,
    instant: (value: number): Instant => value as Instant,
    range: (start: ISODate, end: ISODate): DateRange => ({ start, end }) as DateRange,
} as const;

/** `UTC` is in every engine's tz database. */
export const UTC: TimeZone = unchecked.timeZone("UTC");
