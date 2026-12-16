import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
    datePattern,
    parseTypedDate,
    parseTypedTime,
    timeWords,
    toParts,
    type ISODate,
} from "../../src/core/index.ts";
import { dates } from "./arbitraries.ts";
import { d } from "./helpers.ts";

// Every base locale this engine's Intl knows (about 250), plus a few
// extensions. Locales write dates and times in many ways: AM and PM word
// first, words around or inside the time, words between the fields,
// non-Gregorian default calendars, year-day-month. These tests read them all.
const LETTERS = [..."abcdefghijklmnopqrstuvwxyz"];
const LOCALES = [
    ...Intl.DateTimeFormat.supportedLocalesOf(
        LETTERS.flatMap((x) => LETTERS.flatMap((y) => [x + y, ...LETTERS.map((z) => x + y + z)])),
    ),
    "en-US-u-hc-h24",
    "ja-JP-u-hc-h11",
    "zh-SG",
    "ar-EG",
    // Every numbering system Intl knows, through one locale each.
    ...Intl.supportedValuesOf("numberingSystem").map((nu) => `zh-CN-u-nu-${nu}`),
];

/** What Intl writes for a date in the locale, with a Gregorian year. */
function intlDate(date: ISODate, locale: string): string {
    const { year, month, day } = toParts(date);
    return new Intl.DateTimeFormat(locale, {
        calendar: "gregory",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "UTC",
    }).format(Date.UTC(year, month - 1, day));
}

/** What Intl writes for a time of day, given in minutes after midnight. */
function intlTime(minute: number, hour12: boolean, locale: string): string {
    return new Intl.DateTimeFormat(locale, {
        hour12,
        hour: "numeric",
        minute: "2-digit",
        timeZone: "UTC",
    }).format(Date.UTC(2026, 0, 1, 0, minute));
}

function wallText(minute: number): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}

describe("typed input reads back what Intl writes", () => {
    it("for dates, in every locale", () => {
        for (const locale of LOCALES) {
            const pattern = datePattern(locale);
            for (const date of [d("2026-01-01"), d("2026-12-24"), d("2026-07-28")]) {
                const text = intlDate(date, locale);
                const result = parseTypedDate(text, pattern, {});
                expect(result, `${locale}: ${text}`).toEqual({ ok: true, value: date });
            }
        }
    });

    it("for times, in every locale, on 12-hour and 24-hour clocks", () => {
        for (const locale of LOCALES) {
            const words = timeWords(locale);
            for (const hour12 of [true, false])
                for (const minute of [0, 30, 9 * 60 + 5, 12 * 60 + 30, 21 * 60 + 30]) {
                    const text = intlTime(minute, hour12, locale);
                    const result = parseTypedTime(text, words);
                    expect(result, `${locale}: ${text}`).toEqual({
                        ok: true,
                        value: wallText(minute),
                    });
                }
        }
    });

    it("for random dates in random locales", () => {
        fc.assert(
            fc.property(dates, fc.constantFrom(...LOCALES), (date, locale) => {
                const result = parseTypedDate(intlDate(date, locale), datePattern(locale), {});
                expect(result).toEqual({ ok: true, value: date });
            }),
        );
    });

    it("for random times in random locales", () => {
        const minutes = fc.integer({ min: 0, max: 24 * 60 - 1 });
        fc.assert(
            fc.property(
                minutes,
                fc.boolean(),
                fc.constantFrom(...LOCALES),
                (minute, hour12, locale) => {
                    const result = parseTypedTime(
                        intlTime(minute, hour12, locale),
                        timeWords(locale),
                    );
                    expect(result).toEqual({ ok: true, value: wallText(minute) });
                },
            ),
        );
    });
});
