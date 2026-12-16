import ICAL from "ical.js";
import { expect } from "vitest";
import {
    nextPicker,
    type PickerConfig,
    type PickerEvent,
    type PickerState,
    toICS,
    type CalendarEvent,
    type Instant,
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

/** The one event in an .ics file, as ical.js reads it. */
export function readEvent(ics: string): InstanceType<typeof ICAL.Event> {
    const calendar = new ICAL.Component(ICAL.parse(ics));
    const events = calendar.getAllSubcomponents("vevent");
    expect(events).toHaveLength(1);
    return new ICAL.Event(events[0]);
}

/** Undoes RFC 5545 folding and splits into content lines. */
export function unfold(text: string): string[] {
    return text
        .replace(/\r\n /g, "")
        .split("\r\n")
        .filter((l) => l.length > 0);
}

/** The fixed "now" for DTSTAMP in .ics tests. */
export const NOW: Instant = Date.parse("2026-12-15T11:00:00Z") as Instant;

/** The .ics text for an event that must be valid, with "compatible" DST handling. */
export function ics(event: CalendarEvent): string {
    const result = toICS(event, { now: NOW, disambiguation: "compatible" });
    if (!result.ok) throw new Error(result.problem);
    return result.ics;
}

/** The picker state after each event in turn. */
export function runPicker(
    from: PickerState,
    events: readonly PickerEvent[],
    config: PickerConfig,
): PickerState {
    return events.reduce((state, event) => nextPicker(state, event, config), from);
}
