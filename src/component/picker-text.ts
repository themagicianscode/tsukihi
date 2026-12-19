import {
    parseWallTime,
    toInstant,
    toDayNumber,
    toParts,
    weekdayNames,
    type DateRange,
    type ISODate,
    type Locale,
    type PickerState,
    type TimeZone,
    type WallTime,
    type Weekday,
    type ZonedDateTime,
} from "../core/index.ts";
import type { HeaderText, ZoneText } from "./parts.ts";
import type { WheelText } from "./wheel.ts";

// The words the picker shows, in the user's locale. Field text uses the
// numeric pattern that parseTypedDate reads, so the user can edit it.

const UTC_FORMAT = { timeZone: "UTC" } as const;
const MS_PER_DAY = 86_400_000;

/** Milliseconds at UTC midnight of `date`, for Intl formatters pinned to UTC. */
function utcMs(date: ISODate): number {
    return toDayNumber(date) * MS_PER_DAY;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * One formatter per locale and options. Building one costs far more than
 * formatting, and the panel formats on every event.
 */
function formatter(locale: Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
    const key = `${locale} ${JSON.stringify(options)}`;
    let made = formatters.get(key);
    if (made === undefined) {
        made = new Intl.DateTimeFormat(locale, options);
        formatters.set(key, made);
    }
    return made;
}

/** A day as the field shows it, such as `24/12/2026` in en-GB. */
export function dayText(date: ISODate, locale: Locale): string {
    return formatter(locale, {
        ...UTC_FORMAT,
        calendar: "gregory",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(utcMs(date));
}

/** A short day for the range summary, such as `24 Dec` in en-GB. */
export function shortDayText(date: ISODate, locale: Locale): string {
    const options = { ...UTC_FORMAT, calendar: "gregory", day: "numeric", month: "short" } as const;
    return formatter(locale, options).format(utcMs(date));
}

/** A wall time as the field shows it, such as `18:00`, or `6:00 PM` in en-US. */
export function timeText(time: WallTime, locale: Locale): string {
    const [h = 0, m = 0] = time.split(":").map(Number);
    return formatter(locale, {
        ...UTC_FORMAT,
        hour: "2-digit",
        minute: "2-digit",
    }).format(Date.UTC(1970, 0, 1, h, m));
}

/** The text of each field for the committed value: one field, or two for a range. */
export function fieldTexts(state: PickerState, locale: Locale): readonly string[] {
    switch (state.mode) {
        case "single":
            return [state.committed === null ? "" : dayText(state.committed, locale)];
        case "range":
            return rangeTexts(state.committed, locale);
        case "datetime":
            return [state.committed === null ? "" : zonedFieldText(state.committed, locale)];
    }
}

function rangeTexts(range: DateRange | null, locale: Locale): readonly string[] {
    return range === null ? ["", ""] : [dayText(range.start, locale), dayText(range.end, locale)];
}

/** A date and time in one field, such as `24/12/2026, 18:00`. */
function zonedFieldText({ date, time }: ZonedDateTime, locale: Locale): string {
    return `${dayText(date, locale)}, ${timeText(time, locale)}`;
}

/** The header's words for the month that holds `focus`. */
export function headerText(focus: ISODate, locale: Locale): HeaderText {
    const at = utcMs(focus);
    const format = (options: Intl.DateTimeFormatOptions) =>
        formatter(locale, { ...UTC_FORMAT, calendar: "gregory", ...options });
    const order = format({ year: "numeric", month: "long" })
        .formatToParts(at)
        .map((p) => p.type);
    return {
        month: format({ month: "long" }).format(at),
        year: format({ year: "numeric" }).format(at),
        yearFirst: order.indexOf("year") < order.indexOf("month"),
        prevLabel: "Previous month",
        nextLabel: "Next month",
    };
}

/** Years the wheel offers either side of the focus when `min` or `max` is unset. */
const WHEEL_YEARS = 100;

/**
 * The wheel's words for the month that holds `focus`: the twelve months and
 * the years from `min` to `max` (or a century either way), in the locale.
 */
export function wheelText(focus: ISODate, locale: Locale, bounds: YearBounds): WheelText {
    const { year, month } = toParts(focus);
    const format = (options: Intl.DateTimeFormatOptions, y: number, m: number) => {
        // Date.UTC maps years 0 to 99 to the 1900s. setUTCFullYear doesn't.
        const at = new Date(0);
        at.setUTCFullYear(y, m - 1, 1);
        return formatter(locale, { ...UTC_FORMAT, calendar: "gregory", ...options }).format(at);
    };
    const first = Math.max(1, Math.min(year, bounds.min ?? year - WHEEL_YEARS));
    const last = Math.min(9999, Math.max(year, bounds.max ?? year + WHEEL_YEARS));
    const years = Array.from({ length: last - first + 1 }, (_, i) => first + i);
    const name = new Intl.DisplayNames(locale, { type: "dateTimeField" });
    return {
        months: {
            name: name.of("month") ?? "month",
            // The months loop: five rounds, with the selected month in the middle one.
            labels: Array.from({ length: 60 }, (_, i) =>
                format({ month: "long" }, 2026, (i % 12) + 1),
            ),
            selected: 24 + month - 1,
            value: month,
            min: 1,
            max: 12,
        },
        years: {
            name: name.of("year") ?? "year",
            labels: years.map((y) => format({ year: "numeric" }, y, 1)),
            selected: year - first,
            value: year,
            min: first,
            max: last,
        },
        yearFirst: headerText(focus, locale).yearFirst,
    };
}

/** The years of `min` and `max`, when the picker has them. */
export interface YearBounds {
    readonly min: number | undefined;
    readonly max: number | undefined;
}

/** The day number in the locale's digits, and the full date for screen readers. */
export function dayWords(locale: Locale): (date: ISODate) => { label: string; name: string } {
    const digits = new Intl.NumberFormat(locale, { useGrouping: false });
    const full = formatter(locale, { ...UTC_FORMAT, calendar: "gregory", dateStyle: "full" });
    return (date) => ({ label: digits.format(toParts(date).day), name: full.format(utcMs(date)) });
}

/** The weekday row, without the dots some locales add ("pon." becomes "pon"). */
export function weekdayRow(locale: Locale, weekStart: Weekday): readonly string[] {
    return weekdayNames(locale, weekStart, "short").map((w) => w.replace(".", ""));
}

/** The zone label's words for `zone` on `date` at `time` (noon when no time is set). */
/** The exemplar city of an IANA name: `Europe/Warsaw` gives `Warsaw`. */
export function cityOf(zone: TimeZone): string {
    return zone.split("/").at(-1)?.replaceAll("_", " ") ?? zone;
}

export function zoneText(zone: TimeZone, date: ISODate, time: WallTime | null): ZoneText {
    const city = cityOf(zone);
    const at = time ?? parseWallTime("12:00");
    const instant =
        at === null ? null : toInstant({ date, time: at, timeZone: zone }, "compatible");
    const name =
        instant === null
            ? undefined
            : formatter("en", { timeZone: zone, timeZoneName: "longOffset" })
                  .formatToParts(instant)
                  .find((p) => p.type === "timeZoneName")?.value;
    const offset = name === undefined || name === "GMT" ? "UTC+00:00" : name.replace("GMT", "UTC");
    return { city, offset, zone };
}
