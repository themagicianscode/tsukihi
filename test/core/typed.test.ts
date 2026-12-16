import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
    datePattern,
    parseTypedDate,
    parseTypedTime,
    timeWords,
    toParts,
    type DateConstraints,
} from "../../src/core/index.ts";
import { dates } from "./arbitraries.ts";
import { d } from "./helpers.ts";

// About 110 locales, so the round-trip properties meet the ways Intl writes
// dates and times: AM and PM word first, words around or inside the time,
// words after the year, non-Gregorian default calendars, year-day-month.
const LOCALES = (
    "af am ar ar-EG as az be bg bn bo br bs ca ce cs cy da de dz el en-GB en-IN en-US eo es es-MX et eu fa ff fi fil fo fr fr-CA ga gd gl gu ha" +
    " he hi hr hsb hu hy id ig is it ja ka kk km kn ko ks ku ky lb lo lt lv mi mk ml mn mr ms mt my nb ne nl nn or pa pl ps pt" +
    " pt-PT qu rm ro ru sd se si sk sl so sq sr sr-Latn sv sw ta te tg th ti tk to tr tt ug uk ur uz vi wo xh yo yue zh zh-TW zu"
).split(" ");

function typedDate(text: string, locale: string, constraints: DateConstraints = {}) {
    return parseTypedDate(text, datePattern(locale), constraints);
}

function typedTime(text: string, locale: string) {
    return parseTypedTime(text, timeWords(locale));
}

describe("date pattern", () => {
    it("reads the field order and separator from Intl", () => {
        expect(datePattern("en-GB")).toEqual({
            order: ["day", "month", "year"],
            separator: "/",
            suffix: "",
        });
        expect(datePattern("en-US")).toEqual({
            order: ["month", "day", "year"],
            separator: "/",
            suffix: "",
        });
        expect(datePattern("pl-PL")).toEqual({
            order: ["day", "month", "year"],
            separator: ".",
            suffix: "",
        });
        expect(datePattern("ja-JP")).toEqual({
            order: ["year", "month", "day"],
            separator: "/",
            suffix: "",
        });
    });

    it("keeps the words after the year, without dots or spaces", () => {
        expect(datePattern("bg-BG").suffix).toBe("г");
        expect(typedDate("24.12.2026 г.", "bg-BG")).toEqual({ ok: true, value: d("2026-12-24") });
        expect(typedDate("24.12.2026 x", "bg-BG")).toEqual({
            ok: false,
            problem: { kind: "format" },
        });
    });

    it("drops the direction marks of right-to-left locales", () => {
        expect(datePattern("ar-EG")).toEqual({
            order: ["day", "month", "year"],
            separator: "/",
            suffix: "",
        });
    });
});

describe("time words", () => {
    it("reads the locale's AM and PM words and hour separator, without dots or spaces", () => {
        expect(timeWords("en-US")).toEqual({ am: "am", pm: "pm", separator: ":", plain: "" });
        expect(timeWords("ko-KR")).toEqual({ am: "오전", pm: "오후", separator: ":", plain: "" });
        expect(timeWords("fr-CA")).toEqual({ am: "am", pm: "pm", separator: "h", plain: "" });
        expect(timeWords("hsb").plain).toBe("hodź");
    });
});

describe("typed dates", () => {
    it("reads a four-digit first part as the year, in any locale", () => {
        for (const text of ["2026-12-24", "2026/12/24", "2026.12.24"])
            expect(typedDate(text, "en-US")).toEqual({ ok: true, value: d("2026-12-24") });
    });

    it("reads the locale's order with any separator", () => {
        for (const text of [
            "24/12/2026",
            "24.12.2026",
            "24-12-2026",
            "24 12 2026",
            "24. 12. 2026.",
        ])
            expect(typedDate(text, "en-GB")).toEqual({ ok: true, value: d("2026-12-24") });
        expect(typedDate("12/24/2026", "en-US")).toEqual({
            ok: true,
            value: d("2026-12-24"),
        });
        expect(typedDate("2026/12/24", "ja-JP")).toEqual({
            ok: true,
            value: d("2026-12-24"),
        });
    });

    it("reads one-digit days and months, ISO dates and surrounding spaces", () => {
        expect(typedDate(" 7.2.2026 ", "pl-PL")).toEqual({
            ok: true,
            value: d("2026-02-07"),
        });
        expect(typedDate("2026-02-07", "en-US")).toEqual({
            ok: true,
            value: d("2026-02-07"),
        });
    });

    it("reads Arabic-Indic and full-width digits", () => {
        expect(typedDate("٢٤/١٢/٢٠٢٦", "ar-EG")).toEqual({
            ok: true,
            value: d("2026-12-24"),
        });
        expect(typedDate("２０２６／１２／２４", "ja-JP")).toEqual({
            ok: true,
            value: d("2026-12-24"),
        });
    });

    it("names the format when the text isn't a date", () => {
        for (const text of [
            "",
            "tomorrow",
            "24/12",
            "24/12/26",
            "24/13/2026",
            "0/12/2026",
            "1/2/3/2026",
            "0000-01-01",
            "2026-12",
        ])
            expect(typedDate(text, "en-GB")).toEqual({
                ok: false,
                problem: { kind: "format" },
            });
    });

    it("names the month length for a day past the month's end", () => {
        expect(typedDate("29/02/2026", "en-GB")).toEqual({
            ok: false,
            problem: { kind: "no-such-day", year: 2026, month: 2, days: 28 },
        });
        expect(typedDate("29/02/2028", "en-GB")).toEqual({
            ok: true,
            value: d("2028-02-29"),
        });
    });

    it("checks min, max and disabled days", () => {
        const min = d("2026-12-15");
        const max = d("2026-12-31");
        const disabled = new Set([d("2026-12-25")]);
        const rules = { min, max, disabled };
        expect(typedDate("14/12/2026", "en-GB", rules)).toEqual({
            ok: false,
            problem: { kind: "before-min" },
        });
        expect(typedDate("01/01/2027", "en-GB", rules)).toEqual({
            ok: false,
            problem: { kind: "after-max" },
        });
        expect(typedDate("25/12/2026", "en-GB", rules)).toEqual({
            ok: false,
            problem: { kind: "disabled" },
        });
        expect(typedDate("15/12/2026", "en-GB", rules)).toEqual({ ok: true, value: min });
        expect(typedDate("31/12/2026", "en-GB", rules)).toEqual({ ok: true, value: max });
    });

    it("reads back what Intl writes, in every test locale", () => {
        fc.assert(
            fc.property(dates, fc.constantFrom(...LOCALES), (date, locale) => {
                const { year, month, day } = toParts(date);
                const text = new Intl.DateTimeFormat(locale, {
                    calendar: "gregory",
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                    timeZone: "UTC",
                }).format(Date.UTC(year, month - 1, day));
                expect(typedDate(text, locale)).toEqual({ ok: true, value: date });
            }),
        );
    });
});

describe("typed times", () => {
    it("reads 24-hour times with a colon, a dot or no minutes", () => {
        expect(typedTime("18:30", "pl-PL")).toEqual({ ok: true, value: "18:30" });
        expect(typedTime("9.05", "de-DE")).toEqual({ ok: true, value: "09:05" });
        expect(typedTime("9", "en-GB")).toEqual({ ok: true, value: "09:00" });
        expect(typedTime("0:00", "en-GB")).toEqual({ ok: true, value: "00:00" });
    });

    it("reads AM and PM words before or after the time", () => {
        expect(typedTime("6:30 PM", "en-US")).toEqual({ ok: true, value: "18:30" });
        expect(typedTime("6:30 p.m.", "en-US")).toEqual({ ok: true, value: "18:30" });
        expect(typedTime("12 am", "en-US")).toEqual({ ok: true, value: "00:00" });
        expect(typedTime("12 pm", "en-US")).toEqual({ ok: true, value: "12:00" });
        expect(typedTime("٦:٣٠ م", "ar-EG")).toEqual({ ok: true, value: "18:30" });
        expect(typedTime("오후 6:30", "ko-KR")).toEqual({ ok: true, value: "18:30" });
        expect(typedTime("午後0:30", "ja-JP")).toEqual({ ok: true, value: "12:30" });
        expect(typedTime("6:30 p. m.", "es-ES")).toEqual({ ok: true, value: "18:30" });
        expect(typedTime("６：３０ ＰＭ", "en-US")).toEqual({ ok: true, value: "18:30" });
    });

    it("reads the hour and minute separator of French Canada", () => {
        expect(typedTime("18 h 30", "fr-CA")).toEqual({ ok: true, value: "18:30" });
    });

    it("names the hour range the clock uses", () => {
        expect(typedTime("24:00", "pl-PL")).toEqual({
            ok: false,
            problem: { kind: "hour-range", first: 0, last: 23 },
        });
        expect(typedTime("13 pm", "en-US")).toEqual({
            ok: false,
            problem: { kind: "hour-range", first: 0, last: 12 },
        });
    });

    it("names the minute range", () => {
        expect(typedTime("12:60", "pl-PL")).toEqual({
            ok: false,
            problem: { kind: "minute-range" },
        });
    });

    it("refuses text that isn't a time", () => {
        for (const text of ["", "noon", "18:30:00", "6:30 xm", "am 6 pm", "123"])
            expect(typedTime(text, "en-US")).toEqual({
                ok: false,
                problem: { kind: "format" },
            });
    });

    it("reads back what Intl writes, in every test locale", () => {
        const minutes = fc.integer({ min: 0, max: 24 * 60 - 1 });
        fc.assert(
            fc.property(
                minutes,
                fc.boolean(),
                fc.constantFrom(...LOCALES),
                (minute, hour12, locale) => {
                    const text = new Intl.DateTimeFormat(locale, {
                        hour12,
                        hour: "numeric",
                        minute: "2-digit",
                        timeZone: "UTC",
                    }).format(Date.UTC(2026, 0, 1, 0, minute));
                    const value = `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
                    expect(typedTime(text, locale)).toEqual({ ok: true, value });
                },
            ),
        );
    });
});
