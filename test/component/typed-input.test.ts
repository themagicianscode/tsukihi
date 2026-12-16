import { describe, expect, it } from "vitest";
import {
    typedDate,
    typedDateTime,
    typedRange,
    type TypedContext,
} from "../../src/component/typed-input.ts";
import { datePattern, rangeBetween, timeWords } from "../../src/core/index.ts";
import { d, t, tz } from "../core/helpers.ts";

const context: TypedContext = {
    locale: "en-GB",
    pattern: datePattern("en-GB"),
    words: timeWords("en-GB"),
    constraints: { min: d("2026-03-01"), disabled: new Set([d("2026-12-26")]) },
};
const warsaw = tz("Europe/Warsaw");

describe("typed date", () => {
    it("sends a date that parses, and clears on empty text", () => {
        expect(typedDate("24/12/2026", context)).toEqual({
            kind: "event",
            event: { type: "SET_DATE", day: d("2026-12-24") },
        });
        expect(typedDate("  ", context)).toEqual({ kind: "clear" });
    });

    it("explains text that isn't a date the picker takes", () => {
        const message = (text: string) => typedDate(text, context);
        expect(message("2026-24-12")).toEqual({
            kind: "message",
            field: 0,
            text: "Use DD/MM/YYYY, e.g. 24/12/2026.",
        });
        expect(message("31/02/2027")).toMatchObject({ text: "February has 28 days in 2027." });
        expect(message("01/02/2026")).toMatchObject({ text: "Pick 1 March 2026 or later." });
        expect(message("26/12/2026")).toMatchObject({
            text: "That day can't be picked. Pick another day.",
        });
    });
});

describe("typed range", () => {
    it("sends both ends, swapped when typed in the wrong order", () => {
        expect(typedRange(["18/12/2026", "16/12/2026"], context)).toEqual({
            kind: "event",
            event: { type: "SET_RANGE", range: rangeBetween(d("2026-12-16"), d("2026-12-18")) },
        });
    });

    it("waits for the second end, and clears when both are empty", () => {
        expect(typedRange(["24/12/2026", ""], context)).toEqual({ kind: "wait" });
        expect(typedRange(["", ""], context)).toEqual({ kind: "clear" });
        expect(typedRange(["24/12/2026", ""], context, true)).toMatchObject({
            field: 1,
            text: "Add the end date.",
        });
        expect(typedRange(["", "24/12/2026"], context, true)).toMatchObject({ field: 0 });
    });

    it("puts the message under the field that has the problem", () => {
        expect(typedRange(["x", "28/12/2026"], context)).toMatchObject({ field: 0 });
        expect(typedRange(["24/12/2026", "x"], context)).toMatchObject({ field: 1 });
        expect(typedRange(["24/12/2026", "28/12/2026"], context)).toEqual({
            kind: "message",
            field: 1,
            text: "The dates can't include a day that is not available.",
        });
    });
});

describe("typed date and time", () => {
    it("splits at the space or comma that leaves a date and a time", () => {
        const want = {
            kind: "event",
            event: {
                type: "SET_DATETIME",
                value: { date: d("2026-12-24"), time: t("18:00"), timeZone: warsaw },
            },
        };
        expect(typedDateTime("24/12/2026, 18:00", warsaw, context)).toEqual(want);
        expect(typedDateTime("24/12/2026 18:00", warsaw, context)).toEqual(want);
    });

    it("reads a 12-hour time with its AM or PM word", () => {
        const us = {
            ...context,
            locale: "en-US",
            pattern: datePattern("en-US"),
            words: timeWords("en-US"),
        };
        expect(typedDateTime("12/24/2026, 6:00 PM", warsaw, us)).toMatchObject({
            event: { value: { time: "18:00" } },
        });
    });

    it("names the part that is wrong", () => {
        const message = (text: string) => typedDateTime(text, warsaw, context);
        expect(message("24/12/2026, 25:00")).toMatchObject({ text: "Hours go from 00 to 23." });
        expect(message("01/02/2026, 18:00")).toMatchObject({
            text: "Pick 1 March 2026 or later.",
        });
        expect(message("24/12/2026")).toMatchObject({ text: "Add a time, e.g. 18:00." });
        expect(message("soon")).toMatchObject({ text: "Use DD/MM/YYYY, e.g. 24/12/2026." });
        expect(message("")).toEqual({ kind: "clear" });
        expect(message("29/03/2026, 02:30")).toMatchObject({
            text: "The clocks skip that time on that day. Pick another time.",
        });
    });
});
