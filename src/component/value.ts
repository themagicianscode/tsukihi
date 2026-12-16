import {
    makeRange,
    parseDate,
    parseTimeZone,
    parseWallTime,
    type DateRange,
    type PickerState,
    type ZonedDateTime,
} from "../core/index.ts";

// The text forms of the picker's value: the `value` attribute and what the
// form submits. Each is an ISO or RFC 9557 string, so a server reads it
// without knowing the user's locale.

/** A range as an ISO 8601 interval, such as `2026-12-24/2026-12-28`. */
export function rangeText(range: DateRange): string {
    return `${range.start}/${range.end}`;
}

/** The range in `text`, or `null` when it isn't two dates in order. */
export function parseRangeText(text: string): DateRange | null {
    const [start, end, extra] = text.split("/");
    if (start === undefined || end === undefined || extra !== undefined) return null;
    const a = parseDate(start);
    const b = parseDate(end);
    return a === null || b === null ? null : makeRange(a, b);
}

/**
 * A date and time with its IANA zone in brackets, such as
 * `2026-12-24T18:00[Europe/Warsaw]`. `Temporal.ZonedDateTime.from` reads it.
 */
export function zonedText({ date, time, timeZone }: ZonedDateTime): string {
    return `${date}T${time}[${timeZone}]`;
}

// Seconds and a UTC offset (RFC 9557, Temporal's toString) are allowed. The
// zone in brackets decides the instant, so the offset is ignored.
const ZONED = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2})?)(?:Z|[+-]\d{2}:\d{2})?\[([^\]]+)\]$/;

/** The date and time in `text`, or `null` when any part is invalid. */
export function parseZonedText(text: string): ZonedDateTime | null {
    const [, d = "", t = "", z = ""] = ZONED.exec(text) ?? [];
    const date = parseDate(d);
    const time = parseWallTime(t);
    const timeZone = parseTimeZone(z);
    if (date === null || time === null || timeZone === null) return null;
    return { date, time, timeZone };
}

/** The committed value of `state` as text, or `""` when empty. */
export function valueText(state: PickerState): string {
    switch (state.mode) {
        case "single":
            return state.committed ?? "";
        case "range":
            return state.committed === null ? "" : rangeText(state.committed);
        case "datetime":
            return state.committed === null ? "" : zonedText(state.committed);
    }
}
