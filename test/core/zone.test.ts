import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
    fromInstant,
    listTimeZones,
    offsetAt,
    parseTimeZone,
    parseWallTime,
    toInstant,
    toInstantValue,
    toUtcStamp,
    type Instant,
} from "../../src/core/index.ts";
import { d, t, tz } from "./helpers.ts";

const iso = (s: string): Instant => Date.parse(s) as Instant;
const warsaw = tz("Europe/Warsaw");
const newYork = tz("America/New_York");

describe("parsing", () => {
    it("accepts real zones and rejects others", () => {
        expect(parseTimeZone("Europe/Warsaw")).toBe("Europe/Warsaw");
        expect(parseTimeZone("UTC")).toBe("UTC");
        expect(parseTimeZone("Mars/Olympus_Mons")).toBeNull();
        expect(parseTimeZone("")).toBeNull();
    });

    it("lists zones for a selector", () => {
        const zones = listTimeZones();
        expect(zones).toContain("Europe/Warsaw");
        expect(zones).toContain("UTC");
        expect(zones.length).toBeGreaterThan(300);
        expect(zones).toEqual([...zones].sort());
    });

    it("rejects names too long to be a zone", () => {
        expect(parseTimeZone(`Europe/${"W".repeat(58)}`)).toBeNull();
    });

    it("wraps finite milliseconds as whole instants", () => {
        expect(toInstantValue(1.9)).toBe(1);
        expect(toInstantValue(-1.9)).toBe(-1);
        expect(toInstantValue(Number.NaN)).toBeNull();
        expect(toInstantValue(Number.POSITIVE_INFINITY)).toBeNull();
    });

    it("validates wall times", () => {
        expect(parseWallTime("18:00")).toBe("18:00");
        expect(parseWallTime("23:59:59")).toBe("23:59:59");
        for (const bad of ["24:00", "7:00", "x18:00", "18:60", "18:00:60", "18:00 "])
            expect(parseWallTime(bad)).toBeNull();
    });
});

describe("offsets", () => {
    it("knows winter and summer in Warsaw", () => {
        expect(offsetAt(iso("2026-12-24T12:00:00Z"), warsaw)).toBe(60);
        expect(offsetAt(iso("2026-07-01T12:00:00Z"), warsaw)).toBe(120);
    });

    it("keeps whole minutes for instants with milliseconds", () => {
        expect(offsetAt(iso("2026-12-24T12:00:00.500Z"), warsaw)).toBe(60);
        expect(offsetAt(iso("1969-12-31T23:59:59.500Z"), tz("UTC"))).toBe(0);
    });

    it("handles quarter-hour and half-hour zones", () => {
        expect(offsetAt(iso("2026-12-24T12:00:00Z"), tz("Asia/Kathmandu"))).toBe(345);
        expect(offsetAt(iso("2026-12-24T12:00:00Z"), tz("Australia/Lord_Howe"))).toBe(660); // DST of 30 minutes
        expect(offsetAt(iso("2026-07-01T12:00:00Z"), tz("Australia/Lord_Howe"))).toBe(630);
    });
});

describe("wall time to instant", () => {
    it("converts a plain winter evening", () => {
        expect(
            toInstant({ date: d("2026-12-24"), time: t("18:00"), timeZone: warsaw }, "compatible"),
        ).toBe(iso("2026-12-24T17:00:00Z"));
    });

    it("moves a skipped spring time forward when compatible (Warsaw 2026-03-29 02:30)", () => {
        const skipped = { date: d("2026-03-29"), time: t("02:30"), timeZone: warsaw };
        expect(toInstant(skipped, "compatible")).toBe(iso("2026-03-29T01:30:00Z")); // shows as 03:30
        expect(toInstant(skipped, "earlier")).toBe(iso("2026-03-29T00:30:00Z")); // shows as 01:30
        expect(toInstant(skipped, "reject")).toBeNull();
    });

    it("picks the first of a repeated autumn time when compatible (Warsaw 2026-10-25 02:30)", () => {
        const repeated = { date: d("2026-10-25"), time: t("02:30"), timeZone: warsaw };
        expect(toInstant(repeated, "compatible")).toBe(iso("2026-10-25T00:30:00Z"));
        expect(toInstant(repeated, "later")).toBe(iso("2026-10-25T01:30:00Z"));
        expect(toInstant(repeated, "reject")).toBeNull();
    });

    it("handles New York's transitions too", () => {
        expect(
            toInstant({ date: d("2026-03-08"), time: t("02:30"), timeZone: newYork }, "compatible"),
        ).toBe(iso("2026-03-08T07:30:00Z"));
        expect(
            toInstant({ date: d("2026-11-01"), time: t("01:30"), timeZone: newYork }, "compatible"),
        ).toBe(iso("2026-11-01T05:30:00Z"));
        expect(
            toInstant({ date: d("2026-11-01"), time: t("01:30"), timeZone: newYork }, "later"),
        ).toBe(iso("2026-11-01T06:30:00Z"));
    });
});

describe("instant to wall time", () => {
    it("shows an instant in two zones", () => {
        const i = iso("2026-12-24T17:00:00Z");
        expect(fromInstant(i, warsaw)).toEqual({
            date: "2026-12-24",
            time: "18:00",
            timeZone: "Europe/Warsaw",
        });
        expect(fromInstant(i, newYork)).toEqual({
            date: "2026-12-24",
            time: "12:00",
            timeZone: "America/New_York",
        });
    });

    it("formats UTC stamps for .ics", () => {
        expect(toUtcStamp(iso("2026-12-24T17:00:00Z"))).toBe("20261224T170000Z");
        expect(toUtcStamp(iso("2026-12-24T17:00:05Z"))).toBe("20261224T170005Z");
        expect(toUtcStamp(iso("2026-12-24T00:00:00Z"))).toBe("20261224T000000Z");
    });

    const zones = fc.constantFrom(
        ...[
            "Europe/Warsaw",
            "America/New_York",
            "Australia/Lord_Howe",
            "Asia/Kathmandu",
            "UTC",
            "Pacific/Apia",
        ].map(tz),
    );
    const instants = fc
        .integer({
            min: Date.parse("1950-01-01T00:00:00Z") / 1000,
            max: Date.parse("2060-01-01T00:00:00Z") / 1000,
        })
        .map((s) => (s * 1000) as Instant);

    it("round-trips any instant (one of earlier/later gives it back)", () => {
        fc.assert(
            fc.property(instants, zones, (i, zone) => {
                const wall = fromInstant(i, zone);
                const back = [toInstant(wall, "earlier"), toInstant(wall, "later")];
                expect(back).toContain(i);
            }),
            { numRuns: 3000 },
        );
    });

    it("never returns an instant whose wall time differs, except to skip a gap", () => {
        fc.assert(
            fc.property(instants, zones, (i, zone) => {
                const wall = fromInstant(i, zone);
                const exact = toInstant(wall, "reject");
                if (exact !== null) expect(fromInstant(exact, zone)).toEqual(wall);
            }),
            { numRuns: 3000 },
        );
    });
});

describe("years outside 0001-9999", () => {
    it.each(["-000005-06-01T00:00:00Z", "0000-06-01T00:00:00Z", "+010000-06-01T00:00:00Z"])(
        "refuses %s instead of returning a wrong date",
        (stamp) => {
            expect(() => fromInstant(iso(stamp), warsaw)).toThrow(/outside years 0001-9999/);
        },
    );

    it("keeps year 1", () => {
        expect(fromInstant(iso("0001-06-01T12:00:00Z"), tz("UTC")).date).toBe("0001-06-01");
    });
});
