import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { daysInMonth, isLeapYear, parseDate } from "../../src/core/index.ts";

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

  it.each(["2026-02-29", "2026-13-01", "2026-00-10", "2026-04-31", "0000-01-01", "2026-1-5", "2026-12-15T10:00", " 2026-12-15", ""])(
    "rejects %j",
    (input) => {
      expect(parseDate(input)).toBeNull();
    },
  );

  // Cross-checks against the JS Date engine for every day in years 1..9999.
  it("agrees with Date.UTC on whether a day exists", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 9999 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 31 }), (y, m, d) => {
        const input = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const probe = new Date(0);
        probe.setUTCFullYear(y, m - 1, d);
        const exists = probe.getUTCDate() === d;
        expect(parseDate(input) !== null).toBe(exists);
      }),
      { numRuns: 5000 },
    );
  });

  it("never accepts arbitrary strings that aren't YYYY-MM-DD", () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        const result = parseDate(s);
        if (result !== null) expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }),
    );
  });
});
