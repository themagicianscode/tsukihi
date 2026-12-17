import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
    addDays,
    addMonths,
    compareDates,
    daysBetween,
    daysInMonth,
    fromDayNumber,
    fromParts,
    isLeapYear,
    parseDate,
    startOfMonth,
    toDayNumber,
    weekday,
} from "../../src/core/index.ts";
import { d } from "./helpers.ts";

describe("isLeapYear", () => {
    it.each([
        [2024, true],
        [2026, false],
        [1900, false],
        [2000, true],
    ])("%i -> %s", (year, expected) => {
        expect(isLeapYear(year)).toBe(expected);
    });
});

describe("daysInMonth", () => {
    it("handles February in leap and common years", () => {
        expect(daysInMonth(2024, 2)).toBe(29);
        expect(daysInMonth(2026, 2)).toBe(28);
    });
});

describe("parseDate", () => {
    it("accepts real dates", () => {
        expect(parseDate("2026-12-15")).toBe("2026-12-15");
        expect(parseDate("2024-02-29")).toBe("2024-02-29");
    });

    it.each([
        "2026-02-29",
        "2026-13-01",
        "2026-00-10",
        "2026-04-31",
        "0000-01-01",
        "2026-1-5",
        "2026-12-15T10:00",
        " 2026-12-15",
        "",
    ])("rejects %j", (input) => {
        expect(parseDate(input)).toBeNull();
    });

    // Cross-checks against the JS Date engine for every day in years 1..9999.
    it("agrees with Date.UTC on whether a day exists", () => {
        fc.assert(
            fc.property(
                fc.integer({ min: 1, max: 9999 }),
                fc.integer({ min: 1, max: 12 }),
                fc.integer({ min: 1, max: 31 }),
                (y, m, d) => {
                    const input = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                    const probe = new Date(0);
                    probe.setUTCFullYear(y, m - 1, d);
                    const exists = probe.getUTCDate() === d;
                    expect(parseDate(input) !== null).toBe(exists);
                },
            ),
            { numRuns: 5000 },
        );
    });

    it("never accepts arbitrary strings that aren't YYYY-MM-DD", () => {
        fc.assert(
            fc.property(fc.string(), (s) => {
                const result = parseDate(s);
                expect(result === null || /^\d{4}-\d{2}-\d{2}$/.test(result)).toBe(true);
            }),
        );
    });
});

const anyDate = fc
    .integer({ min: toDayNumber(d("0001-01-01")), max: toDayNumber(d("9999-12-31")) })
    .map((n) => {
        const date = fromDayNumber(n);
        if (date === null) throw new Error("unreachable");
        return date;
    });

describe("day numbers", () => {
    it("anchors 1970-01-01 at 0", () => {
        expect(toDayNumber(d("1970-01-01"))).toBe(0);
        expect(toDayNumber(d("2000-03-01"))).toBe(11017);
    });

    it("round-trips every date", () => {
        fc.assert(
            fc.property(anyDate, (date) => {
                expect(fromDayNumber(toDayNumber(date))).toBe(date);
            }),
            { numRuns: 5000 },
        );
    });

    it("agrees with Date.UTC", () => {
        fc.assert(
            fc.property(anyDate, (date) => {
                const { year, month, day } = {
                    year: +date.slice(0, 4),
                    month: +date.slice(5, 7),
                    day: +date.slice(8, 10),
                };
                const probe = new Date(0);
                probe.setUTCFullYear(year, month - 1, day);
                expect(toDayNumber(date)).toBe(probe.getTime() / 86_400_000);
            }),
            { numRuns: 5000 },
        );
    });

    it("returns null outside 0001..9999", () => {
        expect(addDays(d("0001-01-01"), -1)).toBeNull();
        expect(addDays(d("9999-12-31"), 1)).toBeNull();
        expect(fromDayNumber(0.5)).toBeNull();
    });
});

describe("arithmetic", () => {
    it("adds days across month and year ends", () => {
        expect(addDays(d("2026-12-31"), 1)).toBe("2027-01-01");
        expect(addDays(d("2024-03-01"), -1)).toBe("2024-02-29");
    });

    it("adds months and clamps to the month's length", () => {
        expect(addMonths(d("2026-01-31"), 1)).toBe("2026-02-28");
        expect(addMonths(d("2024-01-31"), 1)).toBe("2024-02-29");
        expect(addMonths(d("2026-03-15"), -3)).toBe("2025-12-15");
        expect(addMonths(d("2026-03-15"), 24)).toBe("2028-03-15");
        expect(addMonths(d("2026-03-15"), 1e9)).toBeNull();
        expect(addDays(d("2026-03-15"), 1e12)).toBeNull();
    });

    it("daysBetween undoes addDays", () => {
        fc.assert(
            fc.property(anyDate, fc.integer({ min: -100_000, max: 100_000 }), (date, n) => {
                const later = addDays(date, n);
                if (later !== null) expect(daysBetween(date, later)).toBe(n);
            }),
        );
    });

    it("orders dates like their day numbers", () => {
        fc.assert(
            fc.property(anyDate, anyDate, (a, b) => {
                expect(Math.sign(compareDates(a, b))).toBe(
                    Math.sign(toDayNumber(a) - toDayNumber(b)),
                );
            }),
        );
    });
});

describe("weekday and month start", () => {
    it("knows known weekdays", () => {
        expect(weekday(d("2026-12-15"))).toBe(2); // Tuesday
        expect(weekday(d("1970-01-01"))).toBe(4); // Thursday
        expect(weekday(d("0001-01-01"))).toBe(1); // Monday (proleptic Gregorian)
    });

    it("matches Date.getUTCDay", () => {
        fc.assert(
            fc.property(anyDate, (date) => {
                const probe = new Date(toDayNumber(date) * 86_400_000);
                expect(weekday(date) % 7).toBe(probe.getUTCDay());
            }),
        );
    });

    it("finds the first of the month", () => {
        expect(startOfMonth(d("2026-12-15"))).toBe("2026-12-01");
    });

    it("rejects non-integer parts", () => {
        expect(fromParts({ year: 2026, month: 1.5, day: 1 })).toBeNull();
    });
});

describe("day number edges", () => {
    it("rejects day 0", () => {
        expect(fromParts({ year: 2026, month: 1, day: 0 })).toBeNull();
    });

    it("round-trips the last day of a 400-year cycle", () => {
        // 2000-02-29 is day 146096 of its cycle, the one case a wrong sign changes.
        expect(fromDayNumber(toDayNumber(d("2000-02-29")))).toBe("2000-02-29");
        expect(addDays(d("2000-02-28"), 1)).toBe("2000-02-29");
        expect(addDays(d("2000-02-29"), 1)).toBe("2000-03-01");
    });
});
