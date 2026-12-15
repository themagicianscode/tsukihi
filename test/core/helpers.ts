import {
    parseDate,
    parseTimeZone,
    parseWallTime,
    type ISODate,
    type TimeZone,
    type WallTime,
} from "../../src/core/index.ts";

/** A known-valid date literal for tests. */
export function d(s: string): ISODate {
    const parsed = parseDate(s);
    if (parsed === null) throw new Error(`bad test date ${s}`);
    return parsed;
}

/** A known-valid zone name for tests. */
export function tz(name: string): TimeZone {
    const z = parseTimeZone(name);
    if (z === null) throw new Error(`bad test zone ${name}`);
    return z;
}

/** A known-valid wall time for tests. */
export function t(s: string): WallTime {
    const w = parseWallTime(s);
    if (w === null) throw new Error(`bad test time ${s}`);
    return w;
}
