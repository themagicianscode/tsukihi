// Metamorphic properties: relations between two runs of the same function,
// so a wrong answer shows up without a known-good expected value.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
    addDays,
    daysBetween,
    fromDayNumber,
    fromInstant,
    makeRange,
    offsetAt,
    parseWallTime,
    rangeLength,
    toDayNumber,
    toICS,
    toInstant,
    UTC,
    weekday,
    type ISODate,
    type Instant,
    type TimedEvent,
    type WallTime,
} from "../../src/core/index.ts";
import { d, tz, winterMarket } from "./helpers.ts";

const NOW = Date.parse("2026-12-15T11:00:00Z") as Instant;

const zones = fc.constantFrom(
    ...["Europe/Warsaw", "America/New_York", "Australia/Lord_Howe", "Asia/Kathmandu", "UTC"].map(
        tz,
    ),
);

const dates = fc
    .integer({ min: toDayNumber(d("2000-01-01")), max: toDayNumber(d("2040-12-31")) })
    .map((n): ISODate => {
        const date = fromDayNumber(n);
        if (date === null) throw new Error("unreachable");
        return date;
    });

// Quarter hours hit the DST gaps and overlaps of every zone above
// (Lord Howe shifts by 30 minutes).
const wallTimes = fc
    .tuple(fc.integer({ min: 0, max: 23 }), fc.constantFrom(0, 15, 30, 45))
    .map(([h, m]): WallTime => {
        const time = parseWallTime(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
        if (time === null) throw new Error("unreachable");
        return time;
    });

const instants = fc
    .integer({
        min: Date.parse("2000-01-01T00:00:00Z") / 60_000,
        max: Date.parse("2040-12-31T00:00:00Z") / 60_000,
    })
    .map((minutes) => (minutes * 60_000) as Instant);

describe("disambiguation modes agree with each other", () => {
    it("earlier <= later, compatible is one of them, and reject only when they differ", () => {
        fc.assert(
            fc.property(dates, wallTimes, zones, (date, time, timeZone) => {
                const wall = { date, time, timeZone };
                const earlier = toInstant(wall, "earlier");
                const later = toInstant(wall, "later");
                const compatible = toInstant(wall, "compatible");
                const reject = toInstant(wall, "reject");
                expect(earlier !== null && later !== null && earlier <= later).toBe(true);
                expect([earlier, later]).toContain(compatible);
                expect(reject).toBe(earlier === later ? earlier : null);
            }),
            { numRuns: 5000 },
        );
    });
});

describe("offsets", () => {
    it("the wall time read as UTC is the instant plus the offset", () => {
        fc.assert(
            fc.property(instants, zones, (instant, timeZone) => {
                const wall = fromInstant(instant, timeZone);
                const asUtc = toInstant({ ...wall, timeZone: UTC }, "reject");
                expect(asUtc).toBe(instant + offsetAt(instant, timeZone) * 60_000);
            }),
            { numRuns: 3000 },
        );
    });
});

describe("dates", () => {
    const steps = fc.integer({ min: -5000, max: 5000 });

    it("adding a and then b days is adding a + b days", () => {
        fc.assert(
            fc.property(dates, steps, steps, (date, a, b) => {
                const stepwise = addDays(date, a);
                expect(stepwise && addDays(stepwise, b)).toBe(addDays(date, a + b));
            }),
        );
    });

    it("whole weeks keep the weekday", () => {
        fc.assert(
            fc.property(dates, fc.integer({ min: -500, max: 500 }), (date, weeks) => {
                const moved = addDays(date, weeks * 7);
                expect(moved && weekday(moved)).toBe(weekday(date));
            }),
        );
    });

    it("a range from a date to n days later is n + 1 days long", () => {
        fc.assert(
            fc.property(dates, fc.integer({ min: 0, max: 2000 }), (start, n) => {
                const end = addDays(start, n);
                const range = end && makeRange(start, end);
                expect(range && rangeLength(range)).toBe(n + 1);
                expect(end && daysBetween(start, end)).toBe(n);
            }),
        );
    });
});

describe(".ics export", () => {
    function timing(event: TimedEvent): string[] {
        const result = toICS(event, { now: NOW, disambiguation: "reject" });
        if (!result.ok) return [result.problem];
        return result.ics.split("\r\n").filter((line) => line.startsWith("DT"));
    }

    it("writes the same moments whichever zone the event is written in", () => {
        fc.assert(
            fc.property(
                instants,
                fc.integer({ min: 0, max: 48 * 60 }),
                zones,
                zones,
                (start, minutes, from, to) => {
                    const end = (start + minutes * 60_000) as Instant;
                    const event = (zone: typeof from): TimedEvent => ({
                        ...winterMarket,
                        start: fromInstant(start, zone),
                        end: fromInstant(end, zone),
                    });
                    const inFrom = timing(event(from));
                    const inTo = timing(event(to));
                    // reject refuses repeated wall times, which a zone change can create.
                    if (inFrom.length === 1 || inTo.length === 1) return;
                    expect(inTo).toEqual(inFrom);
                },
            ),
            { numRuns: 2000 },
        );
    });

    // RFC 5545 section 3.3.11: in TEXT, ";" and "," appear only after a backslash,
    // and a reader undoes the escaping like this.
    const UNESCAPED = /(?:^|[^\\])(?:\\\\)*[;,]/;

    function readText(value: string): string {
        return value.replace(/\\([\\;,nN])/g, (_, c: string) =>
            c === "n" || c === "N" ? "\n" : c,
        );
    }

    it("gives back the title a calendar app will read, escapes and all", () => {
        fc.assert(
            fc.property(fc.string({ maxLength: 120 }), (text) => {
                const title = `x${text}x`;
                const result = toICS(
                    { ...winterMarket, title },
                    { now: NOW, disambiguation: "compatible" },
                );
                if (!result.ok) throw new Error(result.problem);
                const unfolded = result.ics.replace(/\r\n /g, "");
                const summary = unfolded.split("\r\n").find((l) => l.startsWith("SUMMARY:"));
                const value = summary?.slice("SUMMARY:".length) ?? "";
                expect(value).not.toMatch(UNESCAPED);
                expect(readText(value)).toBe(title);
            }),
            { numRuns: 2000 },
        );
    });
});
