import { unchecked } from "./brand.ts";
import { addDays, compareDates, type ISODate } from "./date.ts";
import { coordinatesOf, locationText, type Location } from "./location.ts";
import { horizon, recurrenceOk, rruleLine, type Recurrence } from "./recurrence.ts";
import { vtimezoneLines } from "./vtimezone.ts";
import {
    toInstant,
    toUtcStamp,
    wallTimeExists,
    type Disambiguation,
    type Instant,
    type TimeZone,
    type ZonedDateTime,
} from "./zone.ts";

interface EventDetails {
    readonly title: string;
    readonly description?: string;
    readonly location?: Location;
    /** A link about the event. Only http and https are written. */
    readonly url?: string;
    /**
     * A stable id, so re-importing updates the event instead of duplicating it.
     * When missing, one is derived from the title, times and place, so exporting
     * the same event twice gives the same id.
     */
    readonly uid?: string;
    /**
     * Makes the event repeat. A repeating timed event is written in its start
     * zone with a VTIMEZONE, so it keeps its wall time across daylight saving.
     */
    readonly repeat?: Recurrence;
}

/** An event at set times in a zone. */
export interface TimedEvent extends EventDetails {
    readonly allDay?: false;
    readonly start: ZonedDateTime;
    readonly end: ZonedDateTime;
}

/** An event that fills whole days. `end` is the last day, included. */
export interface AllDayEvent extends EventDetails {
    readonly allDay: true;
    readonly start: ISODate;
    readonly end: ISODate;
}

export type CalendarEvent = TimedEvent | AllDayEvent;

export interface IcsOptions {
    /** Written as PRODID. */
    readonly productId?: string;
    /** When the file is made, written as DTSTAMP. Passed in so the core never reads the clock. */
    readonly now: Instant;
    /** How to read wall times that daylight saving skips or repeats. */
    readonly disambiguation: Disambiguation;
}

export type IcsProblem =
    "empty-title" | "end-before-start" | "time-rejected" | "out-of-range" | "bad-repeat";
export type IcsResult =
    | { readonly ok: true; readonly ics: string }
    | { readonly ok: false; readonly problem: IcsProblem };

const CRLF = "\r\n";
const LAST_SECOND = unchecked.wallTime("23:59:59");
const MAX_LINE_OCTETS = 75;

/**
 * An RFC 5545 calendar file with one event, ready to save as `.ics`.
 * One-off timed events are written in UTC (the reader's calendar shows them
 * in its own zone). Repeating timed events are written in their start zone.
 * All-day events are dates with an exclusive end, as the RFC requires.
 */
export function toICS(event: CalendarEvent, options: IcsOptions): IcsResult {
    const title = cleanText(event.title);
    if (title.length === 0) return { ok: false, problem: "empty-title" };

    const timing = timingLines(event, options.disambiguation);
    if (!timing.ok) return timing;
    const lines: string[] = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        `PRODID:${escapeText(cleanText(options.productId ?? "-//tsukihi//tsukihi//EN"))}`,
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        ...timing.zone,
        "BEGIN:VEVENT",
        `UID:${escapeText(cleanText(event.uid ?? derivedUid(event)))}`,
        `DTSTAMP:${toUtcStamp(options.now)}`,
        ...timing.lines,
        `SUMMARY:${escapeText(title)}`,
        ...detailLines(event),
    ];
    lines.push("END:VEVENT", "END:VCALENDAR");
    return { ok: true, ics: lines.map(foldLine).join(CRLF) + CRLF };
}

/** The optional DESCRIPTION, LOCATION, GEO and URL lines, in that order. */
function detailLines(event: CalendarEvent): string[] {
    const lines: string[] = [];
    const description = cleanText(event.description ?? "");
    if (description.length > 0) lines.push(`DESCRIPTION:${escapeText(description)}`);
    if (event.location !== undefined) lines.push(...locationLines(event.location));
    const link = event.url === undefined ? null : safeHttpUrl(event.url);
    if (link !== null) lines.push(`URL:${link}`);
    return lines;
}

function locationLines(location: NonNullable<CalendarEvent["location"]>): string[] {
    const lines: string[] = [];
    const text = locationText(location);
    if (text !== null) lines.push(`LOCATION:${escapeText(cleanText(text))}`);
    const coords = coordinatesOf(location);
    if (coords !== null) lines.push(`GEO:${coords.lat};${coords.lon}`);
    return lines;
}

type Timing =
    | { readonly ok: true; readonly lines: readonly string[]; readonly zone: readonly string[] }
    | { readonly ok: false; readonly problem: IcsProblem };

function timingLines(event: CalendarEvent, disambiguation: Disambiguation): Timing {
    const startDay = event.allDay === true ? event.start : event.start.date;
    if (event.repeat !== undefined && !recurrenceOk(event.repeat, startDay)) {
        return { ok: false, problem: "bad-repeat" };
    }
    return event.allDay === true ? allDayLines(event) : timedLines(event, disambiguation);
}

function allDayLines(event: AllDayEvent): Timing {
    if (compareDates(event.end, event.start) < 0) return { ok: false, problem: "end-before-start" };
    const exclusiveEnd = addDays(event.end, 1);
    if (exclusiveEnd === null) return { ok: false, problem: "out-of-range" };
    const lines = [
        `DTSTART;VALUE=DATE:${compact(event.start)}`,
        `DTEND;VALUE=DATE:${compact(exclusiveEnd)}`,
    ];
    const { repeat } = event;
    if (repeat !== undefined) {
        lines.push(rruleLine(repeat, repeat.until === undefined ? null : compact(repeat.until)));
    }
    return { ok: true, lines, zone: [] };
}

function timedLines(event: TimedEvent, disambiguation: Disambiguation): Timing {
    const start = toInstant(event.start, disambiguation);
    const end = toInstant(event.end, disambiguation);
    if (start === null || end === null) return { ok: false, problem: "time-rejected" };
    if (end < start) return { ok: false, problem: "end-before-start" };
    if (event.repeat === undefined) {
        const lines = [`DTSTART:${toUtcStamp(start)}`, `DTEND:${toUtcStamp(end)}`];
        return { ok: true, lines, zone: [] };
    }
    return zonedLines(event, event.repeat, [start, end]);
}

/**
 * A repeating timed event in its start zone. DTSTART keeps the wall time as
 * given, even in a daylight saving gap: every later week it exists, and RFC
 * 5545 tells the reader how to place it on the gap day. That rule matches
 * "compatible" only, so a start on the other side of a gap or a repeated
 * hour is refused. The length goes out
 * as an exact DURATION, so an end in another zone or a repeated hour keeps it.
 */
function zonedLines(
    event: TimedEvent,
    repeat: Recurrence,
    [start, end]: readonly [Instant, Instant],
): Timing {
    // RFC 5545 reads a skipped or repeated DTSTART as "compatible" does, so another side is lost.
    if (toInstant(event.start, "compatible") !== start)
        return { ok: false, problem: "time-rejected" };
    const { timeZone } = event.start;
    const param = tzidParam(timeZone);
    const until = repeat.until === undefined ? null : lastInstant(repeat.until, timeZone);
    const lines = [
        `DTSTART;TZID=${param}:${wallStamp(event.start)}`,
        `DURATION:PT${Math.round((end - start) / 1000)}S`,
        rruleLine(repeat, until === null ? null : toUtcStamp(until)),
    ];
    return {
        ok: true,
        lines,
        zone: vtimezoneLines(timeZone, start, horizon(repeat, start, until)),
    };
}

/**
 * The last moment of `date` in `timeZone`, for an inclusive UNTIL: the later
 * pass of a repeated 23:59:59, or the last second before a gap that skips it.
 */
function lastInstant(date: ISODate, timeZone: TimeZone): Instant | null {
    const last = { date, time: LAST_SECOND, timeZone };
    return toInstant(last, wallTimeExists(last) ? "later" : "earlier");
}

/** `20261224T090000`: the wall time with no zone. */
function wallStamp({ date, time }: ZonedDateTime): string {
    return `${compact(date)}T${`${time}:00`.slice(0, 8).replaceAll(":", "")}`;
}

/** An offset zone such as `+05:30` holds a colon, which a parameter value must quote. */
function tzidParam(timeZone: string): string {
    return /[:;,]/.test(timeZone) ? `"${timeZone}"` : timeZone;
}

/** RFC 5545 TEXT escaping: backslash, semicolon, comma, and newlines as `\n`. */
function escapeText(s: string): string {
    return s
        .replace(/\\/g, "\\\\")
        .replace(/;/g, "\\;")
        .replace(/,/g, "\\,")
        .replace(/\r\n|\r|\n/g, "\\n");
}

/** Normalises newlines, turns tabs into spaces and removes other control characters. */
function cleanText(s: string): string {
    return s
        .replace(/\r\n|\r/g, "\n")
        .replace(/\t/g, " ")
        .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/g, "")
        .trim();
}

/** Folds a content line at 75 octets without splitting a UTF-8 character (RFC 5545 section 3.1). */
function foldLine(line: string): string {
    const out: string[] = [];
    let current = "";
    let octets = 0;
    let limit = MAX_LINE_OCTETS;
    for (const char of line) {
        const size = utf8Length(char);
        if (octets + size > limit) {
            out.push(current);
            current = "";
            octets = 0;
            limit = MAX_LINE_OCTETS - 1; // continuation lines start with a space
        }
        current += char;
        octets += size;
    }
    out.push(current);
    return out.join(`${CRLF} `);
}

/**
 * Keeps only absolute http(s) URLs made of characters RFC 3986 allows unencoded
 * (plus `%` escapes). No URL parser: the core has no DOM, and a strict
 * allow-list is enough to keep line breaks and quotes out of the file.
 */
function safeHttpUrl(input: string): string | null {
    const url = input.trim();
    return /^https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+$/.test(url) ? url : null;
}

function compact(date: ISODate): string {
    return date.replaceAll("-", "");
}

/** UTF-8 byte length, computed from code points (the core has no TextEncoder). */
function utf8Length(s: string): number {
    let bytes = 0;
    for (const char of s) bytes += utf8Bytes(char.codePointAt(0) ?? 0);
    return bytes;
}

function utf8Bytes(codePoint: number): number {
    // Stryker disable next-line EqualityOperator: U+0080 is a control character, which cleanText removes from every text line.
    if (codePoint < 0x80) return 1;
    if (codePoint < 0x800) return 2;
    if (codePoint < 0x10000) return 3;
    return 4;
}

/** A deterministic id from the event's content: FNV-1a over its JSON, twice with different seeds. */
function derivedUid(event: CalendarEvent): string {
    const text = JSON.stringify([event.title, event.start, event.end, event.location ?? null]);
    return `${fnv1a(text, 0x811c9dc5)}${fnv1a(text, 0x01000193)}@tsukihi`;
}

function fnv1a(text: string, seed: number): string {
    let hash = seed >>> 0;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
}
