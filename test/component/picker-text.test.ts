import { describe, expect, it } from "vitest";
import { dateTimeMessage, placeholderOf, timeMessage } from "../../src/component/messages.ts";
import {
    dayText,
    dayWords,
    fieldTexts,
    headerText,
    timeText,
    weekdayRow,
    zoneText,
} from "../../src/component/picker-text.ts";
import {
    datePattern,
    dateTimePicker,
    parseTypedDate,
    rangeBetween,
    rangePicker,
    singlePicker,
} from "../../src/core/index.ts";
import { d, t, tz } from "../core/helpers.ts";

describe("picker text", () => {
    it("writes field text that the typed-date parser reads back, in every test locale", () => {
        for (const locale of ["en-GB", "en-US", "pl", "de", "ja", "ar", "th-TH"]) {
            const text = dayText(d("2026-12-24"), locale);
            expect(parseTypedDate(text, datePattern(locale), {})).toEqual({
                ok: true,
                value: "2026-12-24",
            });
        }
    });

    it("writes one field per value part", () => {
        expect(fieldTexts(singlePicker(d("2026-12-24")), "en-GB")).toEqual(["24/12/2026"]);
        expect(
            fieldTexts(rangePicker(rangeBetween(d("2026-12-24"), d("2026-12-28"))), "en-GB"),
        ).toEqual(["24/12/2026", "28/12/2026"]);
        const zoned = { date: d("2026-12-24"), time: t("18:00"), timeZone: tz("Europe/Warsaw") };
        expect(fieldTexts(dateTimePicker(zoned.timeZone, false, zoned), "en-GB")).toEqual([
            "24/12/2026, 18:00",
        ]);
        expect(fieldTexts(rangePicker(), "en-GB")).toEqual(["", ""]);
        expect(timeText(t("18:00"), "en-US")).toBe("06:00 PM");
    });

    it("orders the header the way the locale writes month and year", () => {
        expect(headerText(d("2026-12-24"), "en-GB")).toMatchObject({
            month: "December",
            year: "2026",
            yearFirst: false,
        });
        expect(headerText(d("2026-12-24"), "ja")).toMatchObject({ month: "12月", yearFirst: true });
    });

    it("names days in the locale's digits, with the full date for screen readers", () => {
        expect(dayWords("en-GB")(d("2026-12-24"))).toEqual({
            label: "24",
            name: "Thursday, 24 December 2026",
        });
        expect(dayWords("ar-EG")(d("2026-12-24")).label).toBe("٢٤");
        expect(weekdayRow("pl", 1)[0]).toBe("pon");
    });

    it("shows the zone's city and its offset on the day", () => {
        expect(zoneText(tz("Europe/Warsaw"), d("2026-12-24"), t("18:00"))).toEqual({
            city: "Warsaw",
            offset: "UTC+01:00",
            zone: "Europe/Warsaw",
        });
        expect(zoneText(tz("America/Los_Angeles"), d("2026-07-01"), null).city).toBe("Los Angeles");
        expect(zoneText(tz("UTC"), d("2026-07-01"), null).offset).toBe("UTC+00:00");
    });

    it("writes placeholders and the other messages", () => {
        expect(placeholderOf(datePattern("ja"))).toBe("YYYY/MM/DD");
        expect(timeMessage({ kind: "hour-range", first: 1, last: 12 })).toBe(
            "Hours go from 1 to 12.",
        );
        expect(timeMessage({ kind: "minute-range" })).toBe("Minutes go from 00 to 59.");
        expect(dateTimeMessage("skipped-time")).toBe(
            "The clocks skip that time on that day. Pick another time.",
        );
    });
});
