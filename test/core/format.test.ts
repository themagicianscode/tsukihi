import { describe, expect, it } from "vitest";
import {
    rangeBetween,
    formatDate,
    formatMonthYear,
    formatRange,
    formatZoned,
    monthNames,
    textDirection,
    weekdayNames,
    weekStart,
} from "../../src/core/index.ts";
import { d, t, tz } from "./helpers.ts";

// The five launch locales agreed in the spec.
const LOCALES = ["en-US", "pl-PL", "de-DE", "ja-JP", "ar-EG"] as const;

describe("week start", () => {
    it("follows the locale", () => {
        expect(weekStart("pl-PL")).toBe(1);
        expect(weekStart("de-DE")).toBe(1);
        expect(weekStart("en-US")).toBe(7);
        expect(weekStart("ja-JP")).toBe(7);
        expect(weekStart("ar-EG")).toBe(6);
    });

    it("falls back to Monday for unknown tags", () => {
        expect(weekStart("not a locale")).toBe(1);
    });
});

describe("text direction", () => {
    it("knows right-to-left locales", () => {
        expect(textDirection("ar-EG")).toBe("rtl");
        expect(textDirection("he")).toBe("rtl");
        expect(textDirection("pl-PL")).toBe("ltr");
    });
});

describe("names", () => {
    it("lists months and weekdays in order", () => {
        expect(monthNames("en-US")[0]).toBe("January");
        expect(monthNames("pl-PL")[11]).toBe("grudzień");
        expect(weekdayNames("en-US", 7)).toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
        expect(weekdayNames("pl-PL", 1, "long")[0]).toBe("poniedziałek");
    });

    it.each(LOCALES)("gives 12 distinct months and 7 distinct weekdays in %s", (locale) => {
        expect(new Set(monthNames(locale)).size).toBe(12);
        expect(new Set(weekdayNames(locale, weekStart(locale), "long")).size).toBe(7);
    });
});

describe("dates and ranges", () => {
    it("never shifts a date by the device's zone", () => {
        expect(formatDate(d("2026-12-24"), "en-US")).toBe("December 24, 2026");
        expect(formatDate(d("2026-12-24"), "pl-PL")).toBe("24 grudnia 2026");
    });

    it("captions a month", () => {
        expect(formatMonthYear(2026, 12, "en-US")).toBe("December 2026");
    });

    it("writes ranges the locale's way", () => {
        expect(formatRange(rangeBetween(d("2026-12-24"), d("2026-12-27")), "en-US")).toMatch(
            /^Dec 24\s*–\s*27, 2026$/,
        );
    });

    it.each(LOCALES)("formats without throwing in %s", (locale) => {
        expect(formatDate(d("2026-12-24"), locale).length).toBeGreaterThan(0);
        expect(
            formatRange(rangeBetween(d("2026-12-24"), d("2027-01-02")), locale).length,
        ).toBeGreaterThan(0);
    });
});

describe("zoned date-times", () => {
    it("shows the zone next to the time", () => {
        const text = formatZoned(
            { date: d("2026-12-24"), time: t("18:00"), timeZone: tz("Europe/Warsaw") },
            "en-GB",
        );
        expect(text).toMatch(/^24 Dec 2026, 18:00 (CET|GMT\+1)$/);
    });

    it("returns null for a rejected skipped time", () => {
        expect(
            formatZoned(
                { date: d("2026-03-29"), time: t("02:30"), timeZone: tz("Europe/Warsaw") },
                "en-GB",
                undefined,
                "reject",
            ),
        ).toBeNull();
    });
});
