// Oracle tests for repeating events: ical.js reads our VTIMEZONE and RRULE
// back, and Temporal says what the answer should be.
import fc from "fast-check";
import ICAL from "ical.js";
import { describe, expect, it } from "vitest";
import {
    addDays,
    fromInstant,
    toICS,
    toInstant,
    type CalendarEvent,
    type Frequency,
    type ISODate,
    type Instant,
    type Recurrence,
    type TimeZone,
    type ZonedDateTime,
} from "../../src/core/index.ts";
import { dates, instants, wallTimes, zones } from "./arbitraries.ts";
import { d, NOW, winterMarket } from "./helpers.ts";

const YEAR_MS = 365.25 * 86_400_000;

/** The event's VTIMEZONE as an ical.js zone, and the event itself. */
function readBack(ics: string) {
    const calendar = new ICAL.Component(ICAL.parse(ics));
    const zone = calendar.getFirstSubcomponent("vtimezone");
    if (zone !== null) ICAL.TimezoneService.register(zone);
    const vevent = calendar.getFirstSubcomponent("vevent");
    if (vevent === null) throw new Error("no VEVENT");
    const event = new ICAL.Event(vevent);
    return { zone: zone === null ? null : new ICAL.Timezone(zone), event };
}

function weeklyFrom(start: Instant, timeZone: TimeZone, count?: number): string {
    const begin = fromInstant(start, timeZone);
    const event: CalendarEvent = {
        title: "Call",
        start: begin,
        end: begin,
        repeat: count === undefined ? { frequency: "weekly" } : { frequency: "weekly", count },
    };
    const result = toICS(event, { now: NOW, disambiguation: "compatible" });
    if (!result.ok) throw new Error(result.problem);
    return result.ics;
}

describe("VTIMEZONE read back with ical.js", () => {
    // ical.js finds the offset for a UTC time by comparing it with the local
    // onset times, so it errs for a few hours before each change. The
    // local-to-UTC direction has no such flaw, so the test goes that way.
    it("gives Temporal's instant for any wall time in the next 30 years", () => {
        fc.assert(
            fc.property(
                instants,
                fc.double({ min: 0, max: 29.9, noNaN: true }),
                zones,
                (start, years, timeZone) => {
                    const { zone } = readBack(weeklyFrom(start, timeZone));
                    if (zone === null) throw new Error("no VTIMEZONE");
                    const later = (start +
                        Math.floor((years * YEAR_MS) / 60_000) * 60_000) as Instant;
                    const wall = fromInstant(later, timeZone);
                    // A repeated wall time has two answers, so skip it.
                    if (toInstant(wall, "earlier") !== toInstant(wall, "later")) return;
                    const [year = 0, month = 0, day = 0] = wall.date.split("-").map(Number);
                    const [hour = 0, minute = 0] = wall.time.split(":").map(Number);
                    const time = new ICAL.Time({ year, month, day, hour, minute, second: 0 }, zone);
                    expect(time.toUnixTime() * 1000).toBe(later);
                },
            ),
            { numRuns: 1500 },
        );
    });
});

const UNIT: Readonly<Record<Frequency, (date: ISODate, n: number) => ISODate | null>> = {
    daily: (date, n) => addDays(date, n),
    weekly: (date, n) => addDays(date, 7 * n),
    monthly: (date, n) => shiftMonths(date, n),
    yearly: (date, n) => shiftMonths(date, 12 * n),
};

function shiftMonths(date: ISODate, n: number): ISODate | null {
    const [y = 0, m = 0] = date.split("-").map(Number);
    const total = y * 12 + (m - 1) + n;
    const month = String((total % 12) + 1).padStart(2, "0");
    return `${Math.floor(total / 12)}-${month}-${date.slice(8)}` as ISODate;
}

/** Every start the event reads back with, as epoch milliseconds. */
function occurrences(ics: string): number[] {
    const iterator = readBack(ics).event.iterator();
    const all: number[] = [];
    for (let next = iterator.next(); next !== undefined; next = iterator.next()) {
        all.push(next.toUnixTime() * 1000);
    }
    return all;
}

/**
 * Temporal's starts for `count` steps, or `null` when one is a skipped wall
 * time: ical.js and Temporal differ there, and RFC 5545 leaves it to the reader.
 */
function expectedStarts(first: ZonedDateTime, repeat: Recurrence, count: number) {
    const starts: number[] = [];
    for (let k = 0; k < count; k += 1) {
        const day = UNIT[repeat.frequency](first.date, k * (repeat.interval ?? 1));
        const at = day === null ? null : toInstant({ ...first, date: day }, "reject");
        if (at === null) return null;
        starts.push(at);
    }
    return starts;
}

describe("RRULE read back with ical.js", () => {
    it("repeats at the same wall time across daylight saving", () => {
        const count = 12;
        fc.assert(
            fc.property(
                dates.filter((date) => Number(date.slice(8)) <= 28),
                wallTimes,
                zones,
                fc.constantFrom<Frequency>("daily", "weekly", "monthly", "yearly"),
                fc.integer({ min: 1, max: 3 }),
                (date, time, timeZone, frequency, interval) => {
                    const start = { date, time, timeZone };
                    const repeat: Recurrence = { frequency, interval, count };
                    const expected = expectedStarts(start, repeat, count);
                    if (expected === null) return;
                    const event: CalendarEvent = { title: "Call", start, end: start, repeat };
                    const result = toICS(event, { now: NOW, disambiguation: "reject" });
                    if (!result.ok) throw new Error(result.problem);
                    expect(occurrences(result.ics)).toEqual(expected);
                },
            ),
            { numRuns: 600 },
        );
    });

    it("stops after UNTIL's day and not before", () => {
        const count = (until: string): number => {
            const result = toICS(
                { ...winterMarket, repeat: { frequency: "weekly", until: d(until) } },
                { now: NOW, disambiguation: "compatible" },
            );
            if (!result.ok) throw new Error(result.problem);
            return occurrences(result.ics).length;
        };
        // winterMarket is on Thursdays at 18:00: 24 and 31 December, 7 and 14 January.
        expect(count("2027-01-14")).toBe(4);
        expect(count("2027-01-13")).toBe(3);
    });
});
