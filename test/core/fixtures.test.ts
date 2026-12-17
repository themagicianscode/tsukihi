// Expect tests: each export is written to a committed file. A change in output
// shows up as a diff of that file in the pull request, which is easier to judge
// than the code that produced it. Update on purpose with `npx vitest run -u`.
import { describe, expect, it } from "vitest";
import {
    directionsLinks,
    mapLinks,
    toICS,
    type CalendarEvent,
    type Instant,
    type Location,
} from "../../src/core/index.ts";
import { d, readEvent, t, tz, winterMarket } from "./helpers.ts";

const NOW = Date.UTC(2026, 11, 15, 11, 0, 0) as Instant;
const warsaw = tz("Europe/Warsaw");
const tokyo = tz("Asia/Tokyo");

const EVENTS: Record<string, CalendarEvent> = {
    "timed-warsaw": winterMarket,
    "all-day": {
        allDay: true,
        title: "Christmas holidays",
        start: d("2026-12-24"),
        end: d("2026-12-26"),
    },
    "across-dst-end": {
        title: "Night shift (clocks go back at 03:00)",
        start: { date: d("2026-10-25"), time: t("01:00"), timeZone: warsaw },
        end: { date: d("2026-10-25"), time: t("04:00"), timeZone: warsaw },
    },
    "weekly-warsaw": {
        ...winterMarket,
        title: "Team call (keeps 09:00 Warsaw time all year)",
        start: { date: d("2026-12-22"), time: t("09:00"), timeZone: warsaw },
        end: { date: d("2026-12-22"), time: t("09:30"), timeZone: warsaw },
        repeat: { frequency: "weekly", weekdays: [2, 4], until: d("2027-12-31") },
    },
    "yearly-all-day": {
        allDay: true,
        title: "Leap day birthday",
        start: d("2028-02-29"),
        end: d("2028-02-29"),
        repeat: { frequency: "yearly", count: 5 },
    },
    "polish-and-japanese-text": {
        title: "Spotkanie zespołu / チーム会議",
        description:
            "Zażółć gęślą jaźń; 東京で会いましょう, see you in Tokyo.\nAgenda: kalendarz, strefy czasowe, eksport .ics",
        start: { date: d("2027-01-15"), time: t("10:00"), timeZone: tokyo },
        end: { date: d("2027-01-15"), time: t("11:30"), timeZone: tokyo },
        location: { name: "渋谷スクランブルスクエア", address: "2-24-12 Shibuya, Tokyo" },
    },
};

const PLACES: Record<string, Location> = {
    coordinates: { name: "Old Town Square", lat: 52.2497, lon: 21.0122 },
    address: { address: "Rynek Starego Miasta, Warsaw" },
    "name-only": { name: "Palace of Culture and Science" },
    japanese: { name: "渋谷スクランブルスクエア", address: "2-24-12 Shibuya, Tokyo" },
};

describe("calendar file fixtures", () => {
    it.each(Object.entries(EVENTS))("%s.ics", async (name, event) => {
        const result = toICS(event, { now: NOW, disambiguation: "compatible" });
        if (!result.ok) throw new Error(result.problem);
        await expect(result.ics).toMatchFileSnapshot(`../fixtures/ics/${name}.ics`);
        expect(readEvent(result.ics).summary).toBe(event.title.trim());
    });
});

describe("map link fixtures", () => {
    it("links.json", async () => {
        const all = Object.fromEntries(
            Object.entries(PLACES).map(([k, p]) => [
                k,
                { show: mapLinks(p), directions: directionsLinks(p) },
            ]),
        );
        await expect(`${JSON.stringify(all, null, 2)}\n`).toMatchFileSnapshot(
            "../fixtures/maps/links.json",
        );
    });
});
