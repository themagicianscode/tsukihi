import { describe, expect, it } from "vitest";
import {
    datePattern,
    parseTypedDate,
    parseTypedTime,
    timeWords,
    type DateConstraints,
} from "../../src/core/index.ts";
import { d } from "./helpers.ts";

function typedDate(text: string, locale: string, constraints: DateConstraints = {}) {
    return parseTypedDate(text, datePattern(locale), constraints);
}

function typedTime(text: string, locale: string) {
    return parseTypedTime(text, timeWords(locale));
}

describe("date pattern", () => {
    it("reads the field order and separator from Intl", () => {
        expect(datePattern("en-GB")).toMatchObject({
            order: ["day", "month", "year"],
            separator: "/",
        });
        expect(datePattern("en-US")).toMatchObject({
            order: ["month", "day", "year"],
            separator: "/",
        });
        expect(datePattern("pl-PL")).toMatchObject({
            order: ["day", "month", "year"],
            separator: ".",
        });
        expect(datePattern("ja-JP")).toMatchObject({
            order: ["year", "month", "day"],
            separator: "/",
        });
    });

    it("drops the direction marks of right-to-left locales", () => {
        expect(datePattern("ar-EG")).toMatchObject({
            order: ["day", "month", "year"],
            separator: "/",
        });
    });

    it("keeps the locale's words between and after the fields", () => {
        expect(datePattern("zh-SG").words).toEqual(["年", "月", "日"]);
        expect(typedDate("2026年12月24日", "zh-SG")).toEqual({ ok: true, value: d("2026-12-24") });
        expect(typedDate("24.12.2026 г.", "bg-BG")).toEqual({ ok: true, value: d("2026-12-24") });
        expect(typedDate("24.12.2026 x", "bg-BG")).toEqual({
            ok: false,
            problem: { kind: "format" },
        });
    });
});

describe("time words", () => {
    it("reads the locale's AM and PM words and other time words", () => {
        expect(timeWords("en-US")).toMatchObject({ am: ["am"], pm: ["pm"], h24: false });
        expect(timeWords("ko-KR")).toMatchObject({ am: ["am", "오전"], pm: ["pm", "오후"] });
        expect(timeWords("fr-CA").words).toContain("h");
        expect(timeWords("hsb").words).toContain("hodź");
        expect(timeWords("en-US-u-hc-h24").h24).toBe(true);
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

    it("refuses fields that can't be a day, month or year", () => {
        const format = { ok: false, problem: { kind: "format" } };
        expect(typedDate("24/00/2026", "en-GB")).toEqual(format);
        expect(typedDate("00/12/2026", "en-GB")).toEqual(format);
        expect(typedDate("24/12/0000", "en-GB")).toEqual(format);
        expect(typedDate("001/12/2026", "en-GB")).toEqual(format);
        expect(typedDate("24/012/2026", "en-GB")).toEqual(format);
        expect(typedDate("24/12/0001", "en-GB")).toEqual({ ok: true, value: d("0001-12-24") });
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
});

describe("typed times", () => {
    it("reads 24-hour times with a colon, a dot or no minutes", () => {
        expect(typedTime("18:30", "pl-PL")).toEqual({ ok: true, value: "18:30" });
        // Finnish writes 18.30, but a colon still reads.
        expect(typedTime("18:30", "fi-FI")).toEqual({ ok: true, value: "18:30" });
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

    it("reads AM and PM words that hold digits, and 24 for midnight on h24 clocks", () => {
        expect(typedTime("9:30 1ka", "blo")).toEqual({ ok: true, value: "09:30" });
        expect(typedTime("9:30 2ja", "blo")).toEqual({ ok: true, value: "21:30" });
        expect(typedTime("24:30", "en-US-u-hc-h24")).toEqual({ ok: true, value: "00:30" });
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
        for (const text of [
            "",
            "noon",
            "18:30:00",
            "6:30 xm",
            "am 6 pm",
            "6:30 am pm",
            "6:30 pmam",
            "123",
        ])
            expect(typedTime(text, "en-US")).toEqual({
                ok: false,
                problem: { kind: "format" },
            });
    });
});
