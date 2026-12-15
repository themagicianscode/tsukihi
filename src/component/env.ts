// Things that read the device or need the DOM. Kept out of the core on purpose:
// the core takes the zone, locale and clock as arguments.
import { parseTimeZone, toInstantValue, UTC, type Instant, type TimeZone } from "../core/index.ts";

/** The zone the device is set to, or UTC if the engine reports one it can't use. */
export function systemTimeZone(): TimeZone {
    return parseTimeZone(new Intl.DateTimeFormat().resolvedOptions().timeZone) ?? UTC;
}

/** The current moment from the device clock. */
export function now(): Instant {
    const value = toInstantValue(Date.now());
    if (value === null) throw new RangeError("device clock returned a non-finite time");
    return value;
}

/** The calendar file as a Blob, for a download link or the Web Share API. */
export function icsBlob(ics: string): Blob {
    return new Blob([ics], { type: "text/calendar;charset=utf-8" });
}
