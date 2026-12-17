import { describe, expect, it } from "vitest";
import {
    toICS,
    type CalendarEvent,
    type Disambiguation,
    type IcsResult,
} from "../../src/core/index.ts";
import { d, ics, NOW, t, tz, unfold, winterMarket } from "./helpers.ts";

const warsaw = tz("Europe/Warsaw");
const skipped = { date: d("2026-03-29"), time: t("02:30"), timeZone: warsaw };

function run(event: CalendarEvent, disambiguation: Disambiguation = "compatible"): IcsResult {
    return toICS(event, { now: NOW, disambiguation });
}

function line(event: CalendarEvent, name: string): string | undefined {
    return unfold(ics(event)).find((l) => l.startsWith(`${name}:`));
}

describe("event timing edges", () => {
    it("accepts a one-day all-day event and a zero-length timed event", () => {
        const day = d("2026-12-24");
        expect(run({ allDay: true, title: "Eve", start: day, end: day }).ok).toBe(true);
        expect(run({ ...winterMarket, end: winterMarket.start }).ok).toBe(true);
    });

    it("refuses an all-day event that ends on 9999-12-31", () => {
        const last = d("9999-12-31");
        expect(run({ allDay: true, title: "End", start: last, end: last })).toEqual({
            ok: false,
            problem: "out-of-range",
        });
    });

    it("refuses when only the start or only the end is a rejected time", () => {
        const late = { ...skipped, time: t("05:00") };
        const early = { ...skipped, time: t("00:30") };
        const problem = { ok: false, problem: "time-rejected" };
        expect(run({ ...winterMarket, start: skipped, end: late }, "reject")).toEqual(problem);
        expect(run({ ...winterMarket, start: early, end: skipped }, "reject")).toEqual(problem);
    });
});

describe("text cleaning", () => {
    it("keeps line breaks, turns tabs into spaces and drops other controls", () => {
        const event = { ...winterMarket, description: "a\r\nb\rc\td\u0001e" };
        expect(line(event, "DESCRIPTION")).toBe("DESCRIPTION:a\\nb\\nc de");
    });

    it("drops controls from the product id", () => {
        const result = toICS(winterMarket, {
            now: NOW,
            disambiguation: "compatible",
            productId: "-//a\u0000b\u0080c//EN",
        });
        if (!result.ok) throw new Error(result.problem);
        expect(unfold(result.ics)).toContain("PRODID:-//abc//EN");
    });

    it("trims URLs and keeps http as well as https", () => {
        expect(line({ ...winterMarket, url: " https://example.com/a " }, "URL")).toBe(
            "URL:https://example.com/a",
        );
        expect(line({ ...winterMarket, url: "http://example.com" }, "URL")).toBe(
            "URL:http://example.com",
        );
        expect(line({ ...winterMarket, url: "see https://example.com" }, "URL")).toBeUndefined();
    });
});

describe("folding by UTF-8 size", () => {
    it.each([
        ["߿", 2],
        ["ࠀ", 3],
        ["￿", 3],
        ["\u{10000}", 4],
    ])("counts %j as %i octets", (char, size) => {
        const lines = ics({ ...winterMarket, description: char.repeat(60) })
            .split("\r\n")
            .filter((l) => l.length > 0);
        const first = lines.findIndex((l) => l.startsWith("DESCRIPTION:"));
        const firstLine = lines[first] ?? "";
        const octets = new TextEncoder().encode(firstLine).length;
        expect(octets).toBeLessThanOrEqual(75);
        expect(octets).toBeGreaterThan(75 - size);
    });
});
