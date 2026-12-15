import fc, { type Arbitrary } from "fast-check";
import {
    fromDayNumber,
    parseWallTime,
    toDayNumber,
    type ISODate,
    type Instant,
    type TimeZone,
    type WallTime,
} from "../../src/core/index.ts";
import { d, tz } from "./helpers.ts";

/** Zones with DST gaps and overlaps, half-hour and 45-minute offsets, and none. */
export const zones: Arbitrary<TimeZone> = fc.constantFrom(
    ...[
        "Europe/Warsaw",
        "America/New_York",
        "Australia/Lord_Howe",
        "Asia/Kathmandu",
        "Pacific/Apia",
        "America/Santiago",
        "UTC",
    ].map(tz),
);

/** Dates from 1990 to 2040, the span where tz data is best known. */
export const dates: Arbitrary<ISODate> = fc
    .integer({ min: toDayNumber(d("1990-01-01")), max: toDayNumber(d("2040-12-31")) })
    .map((n): ISODate => {
        const date = fromDayNumber(n);
        if (date === null) throw new Error("unreachable");
        return date;
    });

// Quarter hours hit the DST gaps and overlaps of every zone above
// (Lord Howe shifts by 30 minutes).
export const wallTimes: Arbitrary<WallTime> = fc
    .tuple(fc.integer({ min: 0, max: 23 }), fc.constantFrom(0, 15, 30, 45))
    .map(([h, m]): WallTime => {
        const time = parseWallTime(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
        if (time === null) throw new Error("unreachable");
        return time;
    });

/** Whole-minute instants from 1990 to 2040. */
export const instants: Arbitrary<Instant> = fc
    .integer({
        min: Date.parse("1990-01-01T00:00:00Z") / 60_000,
        max: Date.parse("2040-12-31T00:00:00Z") / 60_000,
    })
    .map((minutes) => (minutes * 60_000) as Instant);
