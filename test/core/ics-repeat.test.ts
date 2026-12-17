import { describe, expect, it } from "vitest";
import {
    toICS,
    type CalendarEvent,
    type Disambiguation,
    type IcsResult,
    type Recurrence,
} from "../../src/core/index.ts";
import { horizon } from "../../src/core/recurrence.ts";
import { vtimezoneLines } from "../../src/core/vtimezone.ts";
import { d, NOW, t, tz, unfold, winterMarket } from "./helpers.ts";

// winterMarket starts on Thursday 24 December 2026 at 18:00 in Warsaw.
const weekly: Recurrence = { frequency: "weekly" };
const warsaw = tz("Europe/Warsaw");

function run(event: CalendarEvent, disambiguation: Disambiguation = "compatible"): IcsResult {
    return toICS(event, { now: NOW, disambiguation });
}

function lines(event: CalendarEvent): string[] {
    const result = run(event);
    if (!result.ok) throw new Error(result.problem);
    return unfold(result.ics);
}

function zoneBlock(event: CalendarEvent): string[] {
    const all = lines(event);
    return all.slice(all.indexOf("BEGIN:VTIMEZONE"), all.indexOf("END:VTIMEZONE") + 1);
}

describe("repeating events", () => {
    it("writes a repeating timed event in its zone, with an RRULE", () => {
        const all = lines({ ...winterMarket, repeat: { ...weekly, interval: 2, count: 5 } });
        expect(all).toContain("DTSTART;TZID=Europe/Warsaw:20261224T180000");
        expect(all).toContain("DURATION:PT10800S");
        expect(all.some((l) => l.startsWith("DTEND"))).toBe(false);
        expect(all).toContain("RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=5");
        expect(all.indexOf("END:VTIMEZONE")).toBeLessThan(all.indexOf("BEGIN:VEVENT"));
    });

    it("keeps one-off timed events in UTC with no VTIMEZONE", () => {
        const all = lines(winterMarket);
        expect(all).toContain("DTSTART:20261224T170000Z");
        expect(all.some((l) => l.startsWith("BEGIN:VTIMEZONE"))).toBe(false);
    });

    it("writes UNTIL as the last second of the last day, in UTC", () => {
        const all = lines({ ...winterMarket, repeat: { ...weekly, until: d("2027-07-01") } });
        // 23:59:59 in Warsaw summer time (UTC+2).
        expect(all).toContain("RRULE:FREQ=WEEKLY;UNTIL=20270701T215959Z");
    });

    it("sorts weekdays and drops repeats", () => {
        const repeat: Recurrence = { ...weekly, weekdays: [5, 4, 1, 4] };
        expect(lines({ ...winterMarket, repeat })).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO,TH,FR");
    });

    it("repeats an all-day event by date, with no zone", () => {
        const birthday: CalendarEvent = {
            allDay: true,
            title: "Birthday",
            start: d("2028-02-29"),
            end: d("2028-02-29"),
            repeat: { frequency: "yearly", until: d("2040-03-01") },
        };
        const all = lines(birthday);
        expect(all).toContain("RRULE:FREQ=YEARLY;UNTIL=20400301");
        expect(all.some((l) => l.includes("TZID"))).toBe(false);
    });

    it("keeps the exact length when the end is in another zone or a repeated hour", () => {
        const end = { date: d("2026-12-25"), time: t("03:00"), timeZone: tz("Asia/Tokyo") };
        // 03:00 in Tokyo (UTC+9) is 19:00 in Warsaw (UTC+1): one hour after the start.
        expect(lines({ ...winterMarket, end, repeat: weekly })).toContain("DURATION:PT3600S");
        // 01:30 Warsaw summer time to 01:30 UTC: two hours, though 03:30 Warsaw wall time repeats.
        const start = { date: d("2027-10-31"), time: t("01:30"), timeZone: warsaw };
        const utcEnd = { ...start, timeZone: tz("UTC") };
        const event = { ...winterMarket, start, end: utcEnd, repeat: weekly };
        expect(lines(event)).toContain("DURATION:PT7200S");
    });

    it("refuses a malformed repeat", () => {
        const bad: Recurrence[] = [
            { ...weekly, interval: 0 },
            { ...weekly, interval: 1.5 },
            { ...weekly, interval: 1000 },
            { ...weekly, count: 0 },
            { ...weekly, count: 10_000 },
            { ...weekly, count: 2, until: d("2027-01-01") },
            { ...weekly, until: d("2026-12-23") },
            { ...weekly, weekdays: [] },
            { ...weekly, weekdays: [1, 2] },
            { frequency: "daily", weekdays: [4] },
        ];
        for (const repeat of bad) {
            expect(run({ ...winterMarket, repeat })).toEqual({ ok: false, problem: "bad-repeat" });
        }
    });

    it("accepts the edges of each limit", () => {
        const good: Recurrence[] = [
            { ...weekly, interval: 999, count: 9999 },
            { ...weekly, count: 1 },
            { ...weekly, until: d("2026-12-24") },
            { ...weekly, weekdays: [4] },
        ];
        for (const repeat of good) expect(run({ ...winterMarket, repeat }).ok).toBe(true);
    });

    it("takes the later pass of a repeated UNTIL second, whatever the disambiguation", () => {
        // Santiago goes back from 00:00 to 23:00 on Saturday 3 April 2027.
        const santiago = tz("America/Santiago");
        const event: CalendarEvent = {
            title: "Late call",
            start: { date: d("2027-03-01"), time: t("23:30"), timeZone: santiago },
            end: { date: d("2027-03-01"), time: t("23:45"), timeZone: santiago },
            repeat: { frequency: "daily", until: d("2027-04-03") },
        };
        const result = run(event, "reject");
        if (!result.ok) throw new Error(result.problem);
        // 23:59:59 at UTC-4, the later pass, not UTC-3.
        expect(unfold(result.ics)).toContain("RRULE:FREQ=DAILY;UNTIL=20270404T035959Z");
    });

    it("ends UNTIL before a gap that skips the last second of the day", () => {
        // Apia skipped 30 December 2011 entirely: the last second before is 29 December at UTC-10.
        const apia = tz("Pacific/Apia");
        const event: CalendarEvent = {
            title: "Daily",
            start: { date: d("2011-12-29"), time: t("09:00"), timeZone: apia },
            end: { date: d("2011-12-29"), time: t("09:30"), timeZone: apia },
            repeat: { frequency: "daily", until: d("2011-12-30") },
        };
        expect(lines(event)).toContain("RRULE:FREQ=DAILY;UNTIL=20111230T095959Z");
    });

    it("keeps a start in a daylight saving gap as given", () => {
        const gap = { date: d("2027-03-28"), time: t("02:30"), timeZone: warsaw };
        const end = { ...gap, time: t("04:00") };
        const all = lines({ ...winterMarket, start: gap, end, repeat: weekly });
        expect(all).toContain("DTSTART;TZID=Europe/Warsaw:20270328T023000");
    });

    it("refuses a start on a side of a gap or repeated hour that RFC 5545 can't keep", () => {
        // Warsaw repeats 02:00 to 03:00 on 31 October 2027 and skips it on 28 March 2027.
        const repeated = { date: d("2027-10-31"), time: t("02:30"), timeZone: warsaw };
        const skipped = { date: d("2027-03-28"), time: t("02:30"), timeZone: warsaw };
        const event = (start: typeof repeated) => ({
            ...winterMarket,
            start,
            end: { ...start, time: t("04:00") },
            repeat: weekly,
        });
        const rejected = { ok: false, problem: "time-rejected" };
        expect(run(event(repeated), "later")).toEqual(rejected);
        expect(run(event(skipped), "earlier")).toEqual(rejected);
        expect(run(event(repeated), "earlier").ok).toBe(true);
        expect(run(event(skipped), "later").ok).toBe(true);
    });

    it("writes seconds of the start, and checks an all-day UNTIL against the start day", () => {
        const start = { ...winterMarket.start, time: t("09:00:30") };
        const all = lines({ ...winterMarket, start, end: start, repeat: weekly });
        expect(all).toContain("DTSTART;TZID=Europe/Warsaw:20261224T090030");
        const day = d("2026-12-24");
        const early = { frequency: "yearly", until: d("2026-12-23") } as const;
        expect(run({ allDay: true, title: "Eve", start: day, end: day, repeat: early })).toEqual({
            ok: false,
            problem: "bad-repeat",
        });
    });

    it("quotes an offset zone in TZID", () => {
        const offset = tz("+05:30");
        const at = { date: d("2026-12-24"), time: t("09:00"), timeZone: offset };
        const all = lines({ ...winterMarket, start: at, end: at, repeat: weekly });
        expect(all).toContain('DTSTART;TZID="+05:30":20261224T090000');
    });
});

describe("VTIMEZONE", () => {
    const at = (zone: string, date = "2026-12-24"): CalendarEvent => ({
        title: "Call",
        start: { date: d(date), time: t("09:00"), timeZone: tz(zone) },
        end: { date: d(date), time: t("10:00"), timeZone: tz(zone) },
        repeat: weekly,
    });

    it("describes Warsaw with two yearly rules, the one in force first", () => {
        expect(zoneBlock(at("Europe/Warsaw"))).toEqual([
            "BEGIN:VTIMEZONE",
            "TZID:Europe/Warsaw",
            "BEGIN:STANDARD",
            "DTSTART:20261025T030000",
            "TZOFFSETFROM:+0200",
            "TZOFFSETTO:+0100",
            "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
            "END:STANDARD",
            "BEGIN:DAYLIGHT",
            "DTSTART:20270328T020000",
            "TZOFFSETFROM:+0100",
            "TZOFFSETTO:+0200",
            "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
            "END:DAYLIGHT",
            "END:VTIMEZONE",
        ]);
    });

    it("uses week numbers, half hours and on-or-after days", () => {
        expect(zoneBlock(at("America/New_York"))).toContain(
            "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
        );
        expect(zoneBlock(at("Australia/Lord_Howe"))).toContain("TZOFFSETTO:+1030");
        // Chile changes on the first Sunday on or after 2 April.
        expect(zoneBlock(at("America/Santiago"))).toContain(
            "RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=SU;BYMONTHDAY=2,3,4,5,6,7,8",
        );
    });

    it("gives a zone with no changes one fixed observance", () => {
        expect(zoneBlock(at("Asia/Tokyo"))).toEqual([
            "BEGIN:VTIMEZONE",
            "TZID:Asia/Tokyo",
            "BEGIN:STANDARD",
            "DTSTART:19700101T000000",
            "TZOFFSETFROM:+0900",
            "TZOFFSETTO:+0900",
            "END:STANDARD",
            "END:VTIMEZONE",
        ]);
    });

    it("lists each change when no yearly rule fits", () => {
        // Warsaw in 1995-1996: the autumn change moved from September to October.
        const block = zoneBlock({
            ...at("Europe/Warsaw", "1995-01-05"),
            repeat: { ...weekly, count: 60 },
        });
        expect(block.some((l) => l.startsWith("RRULE"))).toBe(false);
        expect(block).toContain("DTSTART:19950924T030000");
        expect(block).toContain("DTSTART:19961027T030000");
    });

    it("covers changes after a start before the zone's first known change", () => {
        const old = {
            ...at("Europe/Warsaw", "1870-06-02"),
            repeat: { frequency: "yearly", count: 50 } as const,
        };
        const block = zoneBlock(old);
        expect(block).toContain("DTSTART:18700602T090000");
        expect(block.filter((l) => l.startsWith("DTSTART")).length).toBeGreaterThan(2);
    });

    it("lists a change that falls exactly at the end", () => {
        const block = vtimezoneLines(tz("Europe/Warsaw"), NOW, Date.UTC(2027, 2, 28, 1));
        expect(block).toContain("DTSTART:20270328T020000");
    });

    it("writes offsets with seconds, negative offsets and a zero offset", () => {
        // Monrovia kept UTC-00:44:30 until 1972.
        const monrovia = {
            ...at("Africa/Monrovia", "1971-06-03"),
            repeat: { ...weekly, count: 3 },
        };
        expect(zoneBlock(monrovia)).toContain("TZOFFSETFROM:-004430");
        expect(zoneBlock(at("America/New_York"))).toContain("TZOFFSETFROM:-0500");
        expect(zoneBlock(at("UTC"))).toContain("TZOFFSETTO:+0000");
    });
});

describe("horizon", () => {
    it("reaches a year past UNTIL", () => {
        const until = Date.UTC(2027, 0, 1);
        const end = horizon({ frequency: "weekly", until: d("2027-01-01") }, 0, until);
        expect(end).toBe(until + 366 * 86_400_000);
    });

    it("reaches past runs of months that lack the day", () => {
        // From 31 January 2009 every 17 months, the second time is 31 July 2017.
        const end = horizon(
            { frequency: "monthly", interval: 17, count: 2 },
            Date.UTC(2009, 0, 31),
            null,
        );
        expect(end).toBeGreaterThan(Date.UTC(2017, 6, 31));
    });

    it("reaches past the last time when monthly steps of whole years hit 29 February", () => {
        // From 29 February 2028, every 12 months, 10 times: the 10th is in 2064 at the latest.
        const end = horizon({ frequency: "monthly", interval: 12, count: 10 }, 0, null);
        expect(end).toBeGreaterThan(Date.UTC(2064, 1, 29) - Date.UTC(2028, 1, 29));
    });
});
