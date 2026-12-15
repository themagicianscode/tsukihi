import { addDays, compareDates, type ISODate } from "./date.ts";
import { coordinatesOf, locationText, type Location } from "./location.ts";
import { toInstant, toInstantValue, toUtcStamp, type Disambiguation, type Instant, type ZonedDateTime } from "./zone.ts";

interface EventDetails {
  readonly title: string;
  readonly description?: string;
  readonly location?: Location;
  /** A link about the event. Only http and https are written. */
  readonly url?: string;
  /** A stable id, so re-importing updates the event instead of duplicating it. Generated when missing. */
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
  /** Time written as DTSTAMP; defaults to now. Set it for reproducible output. */
  readonly now?: Instant;
  /** How to read wall times that daylight saving skips or repeats. */
  readonly disambiguation?: Disambiguation;
}

export type IcsProblem = "empty-title" | "end-before-start" | "time-rejected" | "out-of-range";
export type IcsResult = { readonly ok: true; readonly ics: string } | { readonly ok: false; readonly problem: IcsProblem };

const CRLF = "\r\n";
const MAX_LINE_OCTETS = 75;

/**
 * An RFC 5545 calendar file with one event, ready to save as `.ics`.
 * Timed events are written in UTC (the reader's calendar shows them in its own zone);
 * all-day events as dates with an exclusive end, as the RFC requires.
 */
export function toICS(event: CalendarEvent, options: IcsOptions = {}): IcsResult {
  const title = cleanText(event.title);
  if (title.length === 0) return { ok: false, problem: "empty-title" };

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${escapeText(options.productId ?? "-//koyomi//koyomi//EN")}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeText(event.uid ?? randomUid())}`,
    `DTSTAMP:${toUtcStamp(options.now ?? nowInstant())}`,
  ];

  const timing = timingLines(event, options.disambiguation ?? "compatible");
  if (!timing.ok) return timing;
  lines.push(...timing.lines, `SUMMARY:${escapeText(title)}`);

  if (event.description !== undefined && cleanText(event.description).length > 0) {
    lines.push(`DESCRIPTION:${escapeText(cleanText(event.description))}`);
  }
  if (event.location !== undefined) {
    const text = locationText(event.location);
    if (text !== null) lines.push(`LOCATION:${escapeText(cleanText(text))}`);
    const coords = coordinatesOf(event.location);
    if (coords !== null) lines.push(`GEO:${coords.lat};${coords.lon}`);
  }
  const link = event.url === undefined ? null : safeHttpUrl(event.url);
  if (link !== null) lines.push(`URL:${link}`);

  lines.push("END:VEVENT", "END:VCALENDAR");
  return { ok: true, ics: lines.map(foldLine).join(CRLF) + CRLF };
}

/** The calendar file as a Blob, for a download link or the Web Share API. */
export function toICSBlob(ics: string): Blob {
  return new Blob([ics], { type: "text/calendar;charset=utf-8" });
}

type Timing = { readonly ok: true; readonly lines: readonly string[] } | { readonly ok: false; readonly problem: IcsProblem };

function timingLines(event: CalendarEvent, disambiguation: Disambiguation): Timing {
  if (event.allDay === true) {
    if (compareDates(event.end, event.start) < 0) return { ok: false, problem: "end-before-start" };
    const exclusiveEnd = addDays(event.end, 1);
    if (exclusiveEnd === null) return { ok: false, problem: "out-of-range" };
    return { ok: true, lines: [`DTSTART;VALUE=DATE:${compact(event.start)}`, `DTEND;VALUE=DATE:${compact(exclusiveEnd)}`] };
  }
  const start = toInstant(event.start, disambiguation);
  const end = toInstant(event.end, disambiguation);
  if (start === null || end === null) return { ok: false, problem: "time-rejected" };
  if (end < start) return { ok: false, problem: "end-before-start" };
  return { ok: true, lines: [`DTSTART:${toUtcStamp(start)}`, `DTEND:${toUtcStamp(end)}`] };
}

/** RFC 5545 TEXT escaping: backslash, semicolon, comma, and newlines as `\n`. */
function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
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
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= MAX_LINE_OCTETS) return line;
  const out: string[] = [];
  let current = "";
  let octets = 0;
  let limit = MAX_LINE_OCTETS;
  for (const char of line) {
    const size = encoder.encode(char).length;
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

function safeHttpUrl(input: string): string | null {
  try {
    const parsed = new URL(input.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.href; // serialised by the URL parser: no spaces or line breaks
  } catch {
    return null;
  }
}

function compact(date: ISODate): string {
  return date.replaceAll("-", "");
}

function nowInstant(): Instant {
  return toInstantValue(Date.now()) ?? (0 as Instant);
}

function randomUid(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return `${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}@koyomi`;
}
