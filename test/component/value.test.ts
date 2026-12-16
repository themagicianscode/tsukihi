import { describe, expect, it } from "vitest";
import { parseRangeText, parseZonedText, rangeText, zonedText } from "../../src/component/value.ts";
import { rangeBetween } from "../../src/core/index.ts";
import { d, t, tz } from "../core/helpers.ts";

describe("value text", () => {
    it("writes and reads a range as an ISO 8601 interval", () => {
        const stay = rangeBetween(d("2026-12-24"), d("2026-12-28"));
        expect(rangeText(stay)).toBe("2026-12-24/2026-12-28");
        expect(parseRangeText("2026-12-24/2026-12-28")).toEqual(stay);
    });

    it("refuses a range out of order, with a bad date, or with extra parts", () => {
        for (const text of [
            "2026-12-28/2026-12-24",
            "2026-12-24/2026-02-30",
            "2026-12-24",
            "a/b/c",
            "",
        ]) {
            expect(parseRangeText(text)).toBeNull();
        }
    });

    it("writes and reads a date and time with its zone (RFC 9557)", () => {
        const value = { date: d("2026-12-24"), time: t("18:00"), timeZone: tz("Europe/Warsaw") };
        expect(zonedText(value)).toBe("2026-12-24T18:00[Europe/Warsaw]");
        expect(parseZonedText("2026-12-24T18:00[Europe/Warsaw]")).toEqual(value);
        // Temporal's toString adds seconds and the offset; the zone decides.
        const seconds = parseZonedText("2026-12-24T18:00:00+01:00[Europe/Warsaw]");
        expect(seconds).toEqual({ ...value, time: t("18:00:00") });
    });

    it("refuses a date and time with any bad part", () => {
        const bad = [
            "2026-12-24T18:00",
            "2026-12-24T25:00[Europe/Warsaw]",
            "2026-02-30T18:00[Europe/Warsaw]",
            "2026-12-24T18:00[Mars/Olympus]",
            "",
        ];
        for (const text of bad) expect(parseZonedText(text)).toBeNull();
    });
});
