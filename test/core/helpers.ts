import {
    type TimedEvent,
    parseDate,
    parseTimeZone,
    parseWallTime,
    type ISODate,
    type TimeZone,
    type WallTime,
} from "../../src/core/index.ts";

/** A known-valid date literal for tests. */
export function d(s: string): ISODate {
    const parsed = parseDate(s);
    if (parsed === null) throw new Error(`bad test date ${s}`);
    return parsed;
}

/** A known-valid zone name for tests. */
export function tz(name: string): TimeZone {
    const z = parseTimeZone(name);
    if (z === null) throw new Error(`bad test zone ${name}`);
    return z;
}

/** A known-valid wall time for tests. */
export function t(s: string): WallTime {
    const w = parseWallTime(s);
    if (w === null) throw new Error(`bad test time ${s}`);
    return w;
}

/** A timed event in Warsaw with a full location, shared by the export tests. */
export const winterMarket: Readonly<TimedEvent> = {
    title: "Winter market",
    start: { date: d("2026-12-24"), time: t("18:00"), timeZone: tz("Europe/Warsaw") },
    end: { date: d("2026-12-24"), time: t("21:00"), timeZone: tz("Europe/Warsaw") },
    location: {
        name: "Old Town Square",
        address: "Rynek Starego Miasta, Warsaw",
        lat: 52.2497,
        lon: 21.0122,
    },
    url: "https://example.com/market",
};
