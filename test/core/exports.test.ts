import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
    directionsLinks,
    mapLinks,
    toICS,
    type CalendarEvent,
    type Instant,
} from "../../src/core/index.ts";
import { d, t, tz } from "./helpers.ts";

const NOW = Date.parse("2026-12-15T11:00:00Z") as Instant;
const warsaw = tz("Europe/Warsaw");

const market: CalendarEvent = {
    uid: "market-2026@example.com",
    title: "Winter market",
    description: "Mulled apple juice; bring a mug, please.\nKids welcome.",
    start: { date: d("2026-12-24"), time: t("18:00"), timeZone: warsaw },
    end: { date: d("2026-12-24"), time: t("21:00"), timeZone: warsaw },
    location: {
        name: "Old Town Square",
        address: "Rynek Starego Miasta, Warsaw",
        lat: 52.2497,
        lon: 21.0122,
    },
    url: "https://example.com/market",
};

function ics(event: CalendarEvent): string {
    const result = toICS(event, { now: NOW });
    if (!result.ok) throw new Error(result.problem);
    return result.ics;
}

/** Undoes RFC 5545 folding and splits into content lines. */
function unfold(text: string): string[] {
    return text
        .replace(/\r\n /g, "")
        .split("\r\n")
        .filter((l) => l.length > 0);
}

describe("toICS", () => {
    it("writes a complete timed event in UTC", () => {
        expect(unfold(ics(market))).toEqual([
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//koyomi//koyomi//EN",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            "BEGIN:VEVENT",
            "UID:market-2026@example.com",
            "DTSTAMP:20261215T110000Z",
            "DTSTART:20261224T170000Z",
            "DTEND:20261224T200000Z",
            "SUMMARY:Winter market",
            "DESCRIPTION:Mulled apple juice\; bring a mug\\, please.\\nKids welcome.",
            "LOCATION:Old Town Square\\, Rynek Starego Miasta\\, Warsaw",
            "GEO:52.2497;21.0122",
            "URL:https://example.com/market",
            "END:VEVENT",
            "END:VCALENDAR",
        ]);
    });

    it("uses CRLF line endings and ends with one", () => {
        const text = ics(market);
        expect(text.endsWith("\r\n")).toBe(true);
        expect(text.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    });

    it("writes all-day events with an exclusive end date", () => {
        const lines = unfold(
            ics({
                allDay: true,
                uid: "x",
                title: "Holidays",
                start: d("2026-12-24"),
                end: d("2026-12-26"),
            }),
        );
        expect(lines).toContain("DTSTART;VALUE=DATE:20261224");
        expect(lines).toContain("DTEND;VALUE=DATE:20261227");
    });

    it("refuses bad events with a named problem", () => {
        expect(toICS({ ...market, title: "  " }, { now: NOW })).toEqual({
            ok: false,
            problem: "empty-title",
        });
        expect(
            toICS({ ...market, end: { ...market.end, date: d("2026-12-23") } }, { now: NOW }),
        ).toEqual({ ok: false, problem: "end-before-start" });
        expect(
            toICS(
                { allDay: true, title: "x", start: d("2026-12-24"), end: d("2026-12-23") },
                { now: NOW },
            ),
        ).toEqual({ ok: false, problem: "end-before-start" });
        const skipped = { date: d("2026-03-29"), time: t("02:30"), timeZone: warsaw };
        expect(
            toICS(
                { ...market, start: skipped, end: skipped },
                { now: NOW, disambiguation: "reject" },
            ),
        ).toEqual({ ok: false, problem: "time-rejected" });
    });

    it("writes only clean http(s) URLs, whatever is passed in", () => {
        fc.assert(
            fc.property(fc.string({ unit: "binary", maxLength: 80 }), (junk) => {
                const line = unfold(ics({ ...market, url: `https://example.com/${junk}` })).find(
                    (l) => l.startsWith("URL:"),
                );
                if (line !== undefined)
                    expect(line).toMatch(
                        /^URL:https:\/\/example\.com\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]*$/,
                    );
            }),
            { numRuns: 2000 },
        );
    });

    it("drops links that aren't http or https", () => {
        expect(ics({ ...market, url: "javascript:alert(1)" })).not.toContain("URL:");
        expect(ics({ ...market, url: "not a url" })).not.toContain("URL:");
    });

    it("derives the same uid for the same event, and a different one for another", () => {
        const { uid: _uid, ...rest } = market;
        const uidOf = (e: CalendarEvent): string | undefined =>
            unfold(ics(e)).find((l) => l.startsWith("UID:"));
        expect(uidOf(rest)).toMatch(/^UID:[0-9a-f]{16}@koyomi$/);
        expect(uidOf(rest)).toBe(uidOf({ ...rest }));
        expect(uidOf(rest)).not.toBe(uidOf({ ...rest, title: "Spring market" }));
    });

    it("folds long lines at 75 octets without splitting characters", () => {
        const text = ics({ ...market, description: "Zażółć gęślą jaźń 🎄 ".repeat(20) });
        for (const line of text.split("\r\n"))
            expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
        expect(text).not.toContain("�");
        expect(unfold(text).find((l) => l.startsWith("DESCRIPTION:"))).toBe(
            `DESCRIPTION:${"Zażółć gęślą jaźń 🎄 ".repeat(20).trim()}`,
        );
    });

    it("can't be broken by any title, description or location text (injection)", () => {
        const evil = fc.string({ unit: "binary", maxLength: 200 });
        fc.assert(
            fc.property(evil, evil, evil, (title, description, name) => {
                const result = toICS(
                    { ...market, title: `x${title}`, description, location: { name } },
                    { now: NOW },
                );
                if (!result.ok) return;
                const lines = unfold(result.ics);
                // Structure stays intact: one event, and only these properties appear.
                expect(lines.filter((l) => l === "BEGIN:VEVENT")).toHaveLength(1);
                expect(lines.filter((l) => l === "END:VCALENDAR")).toHaveLength(1);
                const allowed =
                    /^(BEGIN|END|VERSION|PRODID|CALSCALE|METHOD|UID|DTSTAMP|DTSTART|DTEND|SUMMARY|DESCRIPTION|LOCATION|GEO|URL)[:;]/;
                for (const line of lines) expect(line).toMatch(allowed);
                expect(lines.filter((l) => l.startsWith("SUMMARY:"))).toHaveLength(1);
                // No raw control characters survive.
                expect(result.ics.replace(/\r\n/g, "")).not.toMatch(/[\u0000-\u001f\u007f]/);
            }),
            { numRuns: 2000 },
        );
    });
});

describe("map links", () => {
    it("prefers coordinates", () => {
        expect(mapLinks(market.location ?? {})).toEqual({
            apple: "https://maps.apple.com/place?coordinate=52.2497%2C21.0122&name=Old%20Town%20Square",
            google: "https://www.google.com/maps/search/?api=1&query=52.2497%2C21.0122",
        });
    });

    it("falls back to the address, then the name", () => {
        expect(mapLinks({ address: "Rynek Starego Miasta, Warsaw" })).toEqual({
            apple: "https://maps.apple.com/place?address=Rynek%20Starego%20Miasta%2C%20Warsaw",
            google: "https://www.google.com/maps/search/?api=1&query=Rynek%20Starego%20Miasta%2C%20Warsaw",
        });
        expect(mapLinks({ name: "Palace of Culture" })?.apple).toBe(
            "https://maps.apple.com/search?query=Palace%20of%20Culture",
        );
    });

    it("ignores impossible coordinates and empty locations", () => {
        expect(mapLinks({ lat: 91, lon: 0, name: "Nowhere" })?.google).toBe(
            "https://www.google.com/maps/search/?api=1&query=Nowhere",
        );
        expect(mapLinks({})).toBeNull();
        expect(mapLinks({ name: "   " })).toBeNull();
    });

    it("builds directions links", () => {
        expect(directionsLinks({ lat: 52.2497, lon: 21.0122 })).toEqual({
            apple: "https://maps.apple.com/directions?destination=52.2497%2C21.0122",
            google: "https://www.google.com/maps/dir/?api=1&destination=52.2497%2C21.0122",
        });
    });

    it("always yields well-formed https URLs on the right host, whatever the text", () => {
        fc.assert(
            fc.property(
                fc.string({ unit: "binary" }),
                fc.string({ unit: "binary" }),
                (name, address) => {
                    const links = mapLinks({ name, address });
                    if (links === null) return;
                    expect(new URL(links.apple).host).toBe("maps.apple.com");
                    expect(new URL(links.google).host).toBe("www.google.com");
                    expect(links.apple + links.google).not.toMatch(/[\s"<>]/);
                },
            ),
            { numRuns: 2000 },
        );
    });
});
