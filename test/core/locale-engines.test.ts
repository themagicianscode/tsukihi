// weekStart and textDirection read Intl.Locale, which engines expose in two
// shapes (a method in newer ones, a getter in older ones) or not at all. Node
// has the method, so these tests swap in fake Locale classes to cover the rest.
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatZoned, textDirection, weekStart } from "../../src/core/index.ts";
import { d, t, tz } from "./helpers.ts";

/** Replaces Intl.Locale with one whose instances carry `fields`. */
function fakeLocale(fields: Record<string, unknown>): void {
    class FakeLocale {
        constructor(tag: string) {
            if (tag === "bad") throw new RangeError("invalid tag");
            Object.assign(this, fields);
        }
    }
    vi.stubGlobal("Intl", { ...Intl, Locale: FakeLocale });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("weekStart on other engines", () => {
    it("reads the method on newer engines", () => {
        fakeLocale({ getWeekInfo: () => ({ firstDay: 6 }), weekInfo: { firstDay: 2 } });
        expect(weekStart("x")).toBe(6);
    });

    it("reads the getter on older engines", () => {
        fakeLocale({ weekInfo: { firstDay: 7 } });
        expect(weekStart("x")).toBe(7);
    });

    it.each([
        ["no week info", {}],
        ["null week info", { weekInfo: null }],
        ["a string", { weekInfo: { firstDay: "7" } }],
        ["a fraction", { weekInfo: { firstDay: 1.5 } }],
        ["zero", { weekInfo: { firstDay: 0 } }],
        ["eight", { weekInfo: { firstDay: 8 } }],
    ])("falls back to Monday for %s", (_, fields) => {
        fakeLocale(fields);
        expect(weekStart("x")).toBe(1);
    });

    it("accepts both ends of 1..7", () => {
        fakeLocale({ weekInfo: { firstDay: 1 } });
        expect(weekStart("x")).toBe(1);
        fakeLocale({ weekInfo: { firstDay: 7 } });
        expect(weekStart("x")).toBe(7);
    });

    it("falls back to Monday for a tag the engine refuses", () => {
        fakeLocale({ weekInfo: { firstDay: 7 } });
        expect(weekStart("bad")).toBe(1);
    });
});

describe("textDirection on other engines", () => {
    it("reads the method on newer engines", () => {
        fakeLocale({ getTextInfo: () => ({ direction: "rtl" }), textInfo: { direction: "ltr" } });
        expect(textDirection("en")).toBe("rtl");
    });

    it("reads the getter on older engines", () => {
        fakeLocale({ textInfo: { direction: "ltr" } });
        expect(textDirection("ar")).toBe("ltr");
        fakeLocale({ textInfo: { direction: "rtl" } });
        expect(textDirection("en")).toBe("rtl");
    });

    it.each([
        ["ar-EG", "rtl"],
        ["HE", "rtl"],
        ["fa", "rtl"],
        ["ur-PK", "rtl"],
        ["en-US", "ltr"],
        ["pl", "ltr"],
        ["", "ltr"],
    ])("uses the language table for %j without text info", (locale, direction) => {
        fakeLocale({ textInfo: { direction: "ttb" } });
        expect(textDirection(locale)).toBe(direction);
    });
});

describe("formatZoned zone names", () => {
    const evening = { date: d("2026-12-24"), time: t("18:00"), timeZone: tz("Asia/Tokyo") };

    it("appends the zone once when the options name none", () => {
        const text = formatZoned(evening, "en-GB", "compatible", { timeStyle: "short" });
        expect(text).toMatch(/^18:00 (GMT\+9|JST)$/);
    });

    it("leaves the zone to the options when they name one", () => {
        const text = formatZoned(evening, "en-GB", "compatible", {
            hour: "2-digit",
            minute: "2-digit",
            timeZoneName: "short",
        });
        expect(text).toMatch(/^18:00 (GMT\+9|JST)$/);
    });
});
