// Type tests: `npm run typecheck` compiles this file, and every
// `@ts-expect-error` must meet an error, so each line below proves that a
// wrong value can't be built. Vitest never runs it.
import { expectTypeOf } from "vitest";
import {
    makeRange,
    parseDate,
    parseTimeZone,
    toICS,
    toInstant,
    UTC,
    type DateRange,
    type Disambiguation,
    type ISODate,
    type Instant,
    type TimeZone,
    type WallTime,
    type ZonedDateTime,
} from "../../src/core/index.ts";

declare const date: ISODate;
declare const time: WallTime;
declare const instant: Instant;
declare const zoned: ZonedDateTime;

// Branded values come only from parsers, never from plain strings or numbers.
// @ts-expect-error a string is not an ISODate
const plainDate: ISODate = "2026-12-24";
// @ts-expect-error a string is not a TimeZone
const plainZone: TimeZone = "Europe/Warsaw";
// @ts-expect-error a string is not a WallTime
const plainTime: WallTime = "18:00";
// @ts-expect-error a number is not an Instant
const plainInstant: Instant = 0;
// @ts-expect-error a range literal skips the start <= end check
const plainRange: DateRange = { start: date, end: date };

// Brands don't mix.
// @ts-expect-error a WallTime is not an ISODate
const timeAsDate: ISODate = time;
// @ts-expect-error a TimeZone is not an ISODate
const zoneAsDate: ISODate = UTC;

// Parsers can fail, so callers must handle null.
expectTypeOf(parseDate).returns.toEqualTypeOf<ISODate | null>();
expectTypeOf(parseTimeZone).returns.toEqualTypeOf<TimeZone | null>();
expectTypeOf(makeRange).returns.toEqualTypeOf<DateRange | null>();
expectTypeOf(toInstant).returns.toEqualTypeOf<Instant | null>();

// Every zoned conversion names its daylight saving mode.
// @ts-expect-error toInstant needs a disambiguation mode
toInstant(zoned);
// @ts-expect-error toICS needs a disambiguation mode
toICS({ title: "x", start: zoned, end: zoned }, { now: instant });
expectTypeOf<Disambiguation>().toEqualTypeOf<"compatible" | "earlier" | "later" | "reject">();

// A zoned date-time needs all three parts.
// @ts-expect-error the zone is missing
const noZone: ZonedDateTime = { date, time };

// Results are read-only.
declare const range: DateRange;
// @ts-expect-error a range can't be moved after the check
range.start = date;

export {};
