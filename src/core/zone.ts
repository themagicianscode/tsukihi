import { unchecked, UTC, type Instant, type TimeZone, type WallTime } from "./brand.ts";
import { fromParts, type ISODate } from "./date.ts";

export type { Instant, TimeZone, WallTime } from "./brand.ts";

/** A wall-clock date and time in a named zone. Stores the rule (zone), never a snapshot (offset). */
export interface ZonedDateTime {
    readonly date: ISODate;
    readonly time: WallTime;
    readonly timeZone: TimeZone;
}

/**
 * What to do with a wall time that a daylight saving change skips or repeats.
 * - `compatible`: a skipped time moves forward by the gap; a repeated time takes the earlier one.
 *   Same as Temporal's default and as most calendar apps. Tsukihi has no default.
 * - `earlier` / `later`: pick that side in both cases.
 * - `reject`: return `null` for skipped or repeated times.
 */
export type Disambiguation = "compatible" | "earlier" | "later" | "reject";

const WALL_TIME = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

/** Validates an IANA zone name, or returns `null` if the browser doesn't know it. */
export function parseTimeZone(name: string): TimeZone | null {
    try {
        new Temporal.ZonedDateTime(0n, name);
        return unchecked.timeZone(name);
    } catch {
        return null;
    }
}

/** Every zone the browser knows, sorted, for a zone selector. Always includes `UTC`. */
export function listTimeZones(): readonly TimeZone[] {
    const names = new Set<string>(Intl.supportedValuesOf("timeZone"));
    names.add("UTC");
    // Stryker disable next-line MethodExpression: ECMA-402 lists zones sorted, and UTC sorts last today. The sort guards against engines that differ.
    return [...names].sort().map(unchecked.timeZone);
}

/** Validates `HH:MM` or `HH:MM:SS` (24-hour). */
export function parseWallTime(input: string): WallTime | null {
    return WALL_TIME.test(input) ? unchecked.wallTime(input) : null;
}

/** Wraps a number of milliseconds as an {@link Instant}, or `null` if not finite. */
export function toInstantValue(ms: number): Instant | null {
    return Number.isFinite(ms) ? unchecked.instant(Math.trunc(ms)) : null;
}

/** The zone's offset from UTC at `instant`, in minutes (Warsaw in winter: 60). */
export function offsetAt(instant: Instant, timeZone: TimeZone): number {
    return zonedAt(instant, timeZone).offsetNanoseconds / 60e9;
}

/** The wall-clock date and time in `timeZone` at `instant`. */
export function fromInstant(instant: Instant, timeZone: TimeZone): ZonedDateTime {
    const z = zonedAt(instant, timeZone);
    const date = fromParts({ year: z.year, month: z.month, day: z.day });
    if (date === null) throw new RangeError("instant is outside years 0001-9999");
    const seconds = z.second === 0 ? "" : `:${pad2(z.second)}`;
    const time = unchecked.wallTime(`${pad2(z.hour)}:${pad2(z.minute)}${seconds}`);
    return { date, time, timeZone };
}

/**
 * The exact moment a wall time happens in its zone. Daylight saving gaps
 * and overlaps follow `disambiguation`, which has no default: every caller
 * decides what a skipped or repeated time means. `null` only with `reject`.
 */
export function toInstant(zoned: ZonedDateTime, disambiguation: Disambiguation): Instant | null {
    try {
        const z = plainOf(zoned).toZonedDateTime(zoned.timeZone, { disambiguation });
        return unchecked.instant(z.epochMilliseconds);
    } catch {
        // Temporal throws only for `reject` on a skipped or repeated time.
        return null;
    }
}

/**
 * Whether the wall time happens at all in its zone. A daylight saving gap
 * skips it, such as 02:30 in Warsaw on 29 March 2026. A repeated time exists.
 */
export function wallTimeExists(zoned: ZonedDateTime): boolean {
    const wall = plainOf(zoned);
    // Stryker disable next-line ObjectLiteral: Temporal's default is also "compatible". The core names it anyway.
    const z = wall.toZonedDateTime(zoned.timeZone, { disambiguation: "compatible" });
    return z.toPlainDateTime().equals(wall);
}

/** Formats an instant as an RFC 5545 / ISO 8601 UTC stamp: `20261224T170000Z`. */
export function toUtcStamp(instant: Instant): string {
    const z = fromInstant(instant, UTC);
    return `${z.date.replaceAll("-", "")}T${z.time.replaceAll(":", "").padEnd(6, "0")}Z`;
}

function zonedAt(instant: Instant, timeZone: TimeZone): Temporal.ZonedDateTime {
    return Temporal.Instant.fromEpochMilliseconds(instant).toZonedDateTimeISO(timeZone);
}

function plainOf({ date, time }: ZonedDateTime): Temporal.PlainDateTime {
    return Temporal.PlainDateTime.from(`${date}T${time}`);
}

function pad2(n: number): string {
    return String(n).padStart(2, "0");
}
