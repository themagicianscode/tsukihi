// Oracle tests: outside code that was written without ours checks our output.
// ical.js reads the .ics files back; temporal-polyfill does the zone math its
// own way. Both are dev dependencies only.
import fc from "fast-check";
import { Temporal } from "temporal-polyfill";
import { describe, expect, it } from "vitest";
import {
    fromInstant,
    parseDate,
    parseWallTime,
    toICS,
    toInstant,
    wallTimeExists,
    type Disambiguation,
    type ISODate,
    type Instant,
    type TimeZone,
    type WallTime,
} from "../../src/core/index.ts";
import { readEvent, tz, winterMarket } from "./helpers.ts";
import { dates, instants, wallTimes, zones } from "./arbitraries.ts";

const NOW = Date.parse("2026-12-15T11:00:00Z") as Instant;

const modes = fc.constantFrom<Disambiguation>("compatible", "earlier", "later", "reject");

/** A date and wall time as Temporal's fields. */
function temporalFields(date: ISODate, time: WallTime) {
    const [year = 0, month = 0, day = 0] = date.split("-").map(Number);
    const [hour = 0, minute = 0] = time.split(":").map(Number);
    return { year, month, day, hour, minute };
}

/** Temporal's answer for a wall time, or null where it refuses (reject). */
function temporalInstant(
    date: ISODate,
    time: WallTime,
    timeZone: string,
    disambiguation: Disambiguation,
): number | null {
    try {
        const zoned = Temporal.ZonedDateTime.from(
            { ...temporalFields(date, time), timeZone },
            { disambiguation },
        );
        return zoned.epochMilliseconds;
    } catch {
        return null;
    }
}

describe("zone math agrees with Temporal", () => {
    it("toInstant gives Temporal's instant in every disambiguation mode", () => {
        fc.assert(
            fc.property(dates, wallTimes, zones, modes, (date, time, timeZone, mode) => {
                const ours = toInstant({ date, time, timeZone }, mode);
                expect(ours).toBe(temporalInstant(date, time, timeZone, mode));
            }),
            { numRuns: 5000 },
        );
    });

    // Random wall times rarely land in a gap or an overlap, so also try the
    // quarter hours around each zone's next transition, found by Temporal.
    const nearTransitions = fc
        .tuple(instants, zones, fc.integer({ min: -8, max: 8 }))
        .map(([instant, timeZone, steps]) => {
            const next = Temporal.Instant.fromEpochMilliseconds(instant)
                .toZonedDateTimeISO(timeZone)
                .getTimeZoneTransition("next");
            if (next === null) return null;
            const wall = next.toPlainDateTime().add({ minutes: steps * 15 });
            const date = parseDate(wall.toPlainDate().toString());
            const time = parseWallTime(wall.toPlainTime().toString({ smallestUnit: "minute" }));
            return date && time && { date, time, timeZone };
        })
        .filter(
            (wall): wall is { date: ISODate; time: WallTime; timeZone: TimeZone } => wall !== null,
        );

    it("toInstant gives Temporal's instant next to DST transitions", () => {
        fc.assert(
            fc.property(nearTransitions, modes, (wall, mode) => {
                const ours = toInstant(wall, mode);
                expect(ours).toBe(temporalInstant(wall.date, wall.time, wall.timeZone, mode));
            }),
            { numRuns: 3000 },
        );
    });

    it("wallTimeExists agrees with Temporal next to DST transitions", () => {
        fc.assert(
            fc.property(nearTransitions, (wall) => {
                const fields = temporalFields(wall.date, wall.time);
                const back = Temporal.ZonedDateTime.from({ ...fields, timeZone: wall.timeZone });
                const kept = back.toPlainDateTime().equals(Temporal.PlainDateTime.from(fields));
                expect(wallTimeExists(wall)).toBe(kept);
            }),
            { numRuns: 3000 },
        );
    });

    it("fromInstant gives Temporal's wall time", () => {
        fc.assert(
            fc.property(instants, zones, (instant, timeZone) => {
                const theirs = Temporal.Instant.fromEpochMilliseconds(instant)
                    .toZonedDateTimeISO(timeZone)
                    .toPlainDateTime();
                const ours = fromInstant(instant, timeZone);
                expect(`${ours.date}T${ours.time}`).toBe(
                    theirs.toString({ smallestUnit: "minute" }),
                );
            }),
            { numRuns: 3000 },
        );
    });
});

describe(".ics files read back with ical.js", () => {
    it("gives back the text and times of any event", () => {
        // Control characters and line separators are dropped on purpose (cleanText).
        const text = fc
            .string({ unit: "grapheme", maxLength: 80 })
            .filter((s) => !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(s))
            .map((s) => `x${s}x`);
        fc.assert(
            fc.property(
                text,
                text,
                text,
                instants,
                fc.integer({ min: 0, max: 48 * 60 }),
                zones,
                (title, description, name, start, minutes, zone) => {
                    const end = (start + minutes * 60_000) as Instant;
                    const result = toICS(
                        {
                            ...winterMarket,
                            title,
                            description,
                            location: { name },
                            start: fromInstant(start, zone),
                            end: fromInstant(end, zone),
                        },
                        { now: NOW, disambiguation: "compatible" },
                    );
                    // Across a backward DST change both ends can resolve to the earlier
                    // pass, so the end lands before the start. toICS rightly refuses that.
                    if (!result.ok && result.problem === "end-before-start") return;
                    if (!result.ok) throw new Error(result.problem);
                    const event = readEvent(result.ics);
                    expect([event.summary, event.description, event.location]).toEqual([
                        title,
                        description,
                        name,
                    ]);
                    // A repeated wall time reads back as its earlier instant.
                    const back = toInstant(fromInstant(start, zone), "compatible");
                    expect(event.startDate.toUnixTime() * 1000).toBe(back);
                },
            ),
            {
                numRuns: 1000,
                // Codex's case: 02:50 and 02:10 Warsaw wall times, both in the repeated hour.
                examples: [
                    [
                        "xx",
                        "xx",
                        "xx",
                        Date.parse("2026-10-25T00:50:00Z") as Instant,
                        20,
                        tz("Europe/Warsaw"),
                    ],
                ],
            },
        );
    });
});
