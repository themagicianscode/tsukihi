import { unchecked, UTC, type Instant, type TimeZone, type WallTime } from "./brand.ts";
import { fromParts, toDayNumber, type ISODate } from "./date.ts";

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
 *   Same as Temporal's default and as most calendar apps. Koyomi has no default.
 * - `earlier` / `later`: pick that side in both cases.
 * - `reject`: return `null` for skipped or repeated times.
 */
export type Disambiguation = "compatible" | "earlier" | "later" | "reject";

const MS_PER_DAY = 86_400_000;
const WALL_TIME = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Validates an IANA zone name, or returns `null` if the browser doesn't know it. */
export function parseTimeZone(name: string): TimeZone | null {
    if (name.length === 0 || name.length > 64) return null;
    try {
        formatterFor(name);
        return unchecked.timeZone(name);
    } catch {
        return null;
    }
}

/** Every zone the browser knows, sorted, for a zone selector. Always includes `UTC`. */
export function listTimeZones(): readonly TimeZone[] {
    const names = new Set<string>(Intl.supportedValuesOf("timeZone"));
    names.add("UTC");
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
    return (wallMsOf(instant, timeZone) - instant) / 60_000;
}

/** The wall-clock date and time in `timeZone` at `instant`. */
export function fromInstant(instant: Instant, timeZone: TimeZone): ZonedDateTime {
    const wall = wallMsOf(instant, timeZone);
    const dayNumber = Math.floor(wall / MS_PER_DAY);
    const msOfDay = wall - dayNumber * MS_PER_DAY;
    const date = dateFromDayNumber(dayNumber);
    const h = Math.floor(msOfDay / 3_600_000);
    const m = Math.floor((msOfDay % 3_600_000) / 60_000);
    const s = Math.floor((msOfDay % 60_000) / 1000);
    const time = unchecked.wallTime(`${pad2(h)}:${pad2(m)}${s === 0 ? "" : `:${pad2(s)}`}`);
    return { date, time, timeZone };
}

/**
 * The exact moment a wall time happens in its zone. Daylight saving gaps
 * and overlaps follow `disambiguation`, which has no default: every caller
 * decides what a skipped or repeated time means. `null` only with `reject`.
 */
export function toInstant(zoned: ZonedDateTime, disambiguation: Disambiguation): Instant | null {
    const { wall, before, after, candidates } = wallCandidates(zoned);
    const [first, second] = candidates;
    if (first !== undefined && second === undefined) return unchecked.instant(first);
    if (first !== undefined && second !== undefined) {
        // Overlap: the wall time happens twice.
        if (disambiguation === "reject") return null;
        return unchecked.instant(disambiguation === "later" ? second : first);
    }
    // Gap: the wall time never happens.
    if (disambiguation === "reject") return null;
    // `before` puts us after the gap (forward shift), `after` before it.
    return unchecked.instant(disambiguation === "earlier" ? wall - after : wall - before);
}

/**
 * Whether the wall time happens at all in its zone. A daylight saving gap
 * skips it, such as 02:30 in Warsaw on 29 March 2026. A repeated time exists.
 */
export function wallTimeExists(zoned: ZonedDateTime): boolean {
    return wallCandidates(zoned).candidates.length > 0;
}

/** The instants that show this wall time (none in a gap, two in an overlap), sorted. */
function wallCandidates(zoned: ZonedDateTime) {
    const wall = wallMsOfLocal(zoned.date, zoned.time);
    const zone = zoned.timeZone;
    // Offsets a day either side bracket any single transition.
    const before = offsetAt(unchecked.instant(wall - MS_PER_DAY), zone) * 60_000;
    const after = offsetAt(unchecked.instant(wall + MS_PER_DAY), zone) * 60_000;
    const candidates = [...new Set([wall - before, wall - after])]
        .filter((t) => wallMsOf(unchecked.instant(t), zone) === wall)
        .sort((x, y) => x - y);
    return { wall, before, after, candidates };
}

/** Formats an instant as an RFC 5545 / ISO 8601 UTC stamp: `20261224T170000Z`. */
export function toUtcStamp(instant: Instant): string {
    const z = fromInstant(instant, UTC);
    const [h = "00", m = "00", s = "00"] = z.time.split(":");
    return `${z.date.replaceAll("-", "")}T${h}${m}${s}Z`;
}

function formatterFor(timeZone: string): Intl.DateTimeFormat {
    let f = formatters.get(timeZone);
    if (f === undefined) {
        f = new Intl.DateTimeFormat("en-US", {
            timeZone,
            hourCycle: "h23",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            era: "short",
        });
        formatters.set(timeZone, f);
    }
    return f;
}

/** The zone's wall clock at `instant`, expressed as "UTC milliseconds" of that wall time. */
function wallMsOf(instant: Instant, timeZone: TimeZone): number {
    const parts = formatterFor(timeZone).formatToParts(new Date(instant));
    const get = (type: Intl.DateTimeFormatPartTypes): number =>
        Number(parts.find((p) => p.type === type)?.value ?? NaN);
    const era = parts.find((p) => p.type === "era")?.value;
    const year = era === "BC" ? 1 - get("year") : get("year");
    const utc = new Date(0);
    utc.setUTCFullYear(year, get("month") - 1, get("day"));
    utc.setUTCHours(get("hour"), get("minute"), get("second"), 0);
    // Intl drops milliseconds; carry them over from the instant.
    return utc.getTime() + (((instant % 1000) + 1000) % 1000);
}

function wallMsOfLocal(date: ISODate, time: WallTime): number {
    const [h = 0, m = 0, s = 0] = time.split(":").map(Number);
    return toDayNumber(date) * MS_PER_DAY + h * 3_600_000 + m * 60_000 + s * 1000;
}

function dateFromDayNumber(dayNumber: number): ISODate {
    const probe = new Date(dayNumber * MS_PER_DAY);
    const date = fromParts({
        year: probe.getUTCFullYear(),
        month: probe.getUTCMonth() + 1,
        day: probe.getUTCDate(),
    });
    if (date === null) throw new RangeError("instant is outside years 0001-9999");
    return date;
}

function pad2(n: number): string {
    return String(n).padStart(2, "0");
}
