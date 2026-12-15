import { addDays, compareDates, type ISODate } from "./date.ts";
import { coordinatesOf, locationText, type Location } from "./location.ts";
import {
    toInstant,
    toUtcStamp,
    type Disambiguation,
    type Instant,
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
    readonly disambiguation?: Disambiguation;
}

export type IcsProblem = "empty-title" | "end-before-start" | "time-rejected" | "out-of-range";
export type IcsResult =
    | { readonly ok: true; readonly ics: string }
    | { readonly ok: false; readonly problem: IcsProblem };

const CRLF = "\r\n";
const MAX_LINE_OCTETS = 75;

/**
 * An RFC 5545 calendar file with one event, ready to save as `.ics`.
 * Timed events are written in UTC (the reader's calendar shows them in its own zone);
 * all-day events as dates with an exclusive end, as the RFC requires.
 */
export function toICS(event: CalendarEvent, options: IcsOptions): IcsResult {
    const title = cleanText(event.title);
    if (title.length === 0) return { ok: false, problem: "empty-title" };

    const lines: string[] = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        `PRODID:${escapeText(options.productId ?? "-//koyomi//koyomi//EN")}`,
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        `UID:${escapeText(cleanText(event.uid ?? derivedUid(event)))}`,
        `DTSTAMP:${toUtcStamp(options.now)}`,
    ];

    const timing = timingLines(event, options.disambiguation ?? "compatible");
    if (!timing.ok) return timing;
    lines.push(...timing.lines, `SUMMARY:${escapeText(title)}`, ...detailLines(event));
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
    | { readonly ok: true; readonly lines: readonly string[] }
    | { readonly ok: false; readonly problem: IcsProblem };

function timingLines(event: CalendarEvent, disambiguation: Disambiguation): Timing {
    if (event.allDay === true) {
        if (compareDates(event.end, event.start) < 0)
            return { ok: false, problem: "end-before-start" };
        const exclusiveEnd = addDays(event.end, 1);
        if (exclusiveEnd === null) return { ok: false, problem: "out-of-range" };
        return {
            ok: true,
            lines: [
                `DTSTART;VALUE=DATE:${compact(event.start)}`,
                `DTEND;VALUE=DATE:${compact(exclusiveEnd)}`,
            ],
        };
    }
    const start = toInstant(event.start, disambiguation);
    const end = toInstant(event.end, disambiguation);
    if (start === null || end === null) return { ok: false, problem: "time-rejected" };
    if (end < start) return { ok: false, problem: "end-before-start" };
    return { ok: true, lines: [`DTSTART:${toUtcStamp(start)}`, `DTEND:${toUtcStamp(end)}`] };
}

/** RFC 5545 TEXT escaping: backslash, semicolon, comma, and newlines as `\n`. */
function escapeText(s: string): string {
    return s
        .replace(/\\/g, "\\\\")
        .replace(/;/g, "\;")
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
    if (utf8Length(line) <= MAX_LINE_OCTETS) return line;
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
    if (codePoint < 0x80) return 1;
    if (codePoint < 0x800) return 2;
    if (codePoint < 0x10000) return 3;
    return 4;
}

/** A deterministic id from the event's content: FNV-1a over its JSON, twice with different seeds. */
function derivedUid(event: CalendarEvent): string {
    const text = JSON.stringify([event.title, event.start, event.end, event.location ?? null]);
    return `${fnv1a(text, 0x811c9dc5)}${fnv1a(text, 0x01000193)}@koyomi`;
}

function fnv1a(text: string, seed: number): string {
    let hash = seed >>> 0;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
}
