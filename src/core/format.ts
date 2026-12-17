import { unchecked } from "./brand.ts";
import { toDayNumber, type ISODate, type Weekday } from "./date.ts";
import type { DateRange } from "./range.ts";
import { toInstant, type Disambiguation, type ZonedDateTime } from "./zone.ts";

/** A BCP 47 locale tag such as `pl-PL`, `en-US` or `ar-EG`. */
export type Locale = string;

export type TextDirection = "ltr" | "rtl";

const MS_PER_DAY = 86_400_000;

const RTL_LANGUAGES = new Set([
    "ar",
    "arc",
    "dv",
    "fa",
    "ha",
    "he",
    "iw",
    "khw",
    "ks",
    "ku",
    "ps",
    "sd",
    "ur",
    "yi",
]);

/** First day of the week for a locale (Poland: Monday = 1, United States: Sunday = 7). Falls back to Monday. */
export function weekStart(locale: Locale): Weekday {
    const day = localeField(locale, "getWeekInfo", "weekInfo", "firstDay");
    // Stryker disable next-line ConditionalExpression,EqualityOperator: Number.isInteger refuses non-numbers, and the fallback is also 1 (Monday).
    return typeof day === "number" && Number.isInteger(day) && day >= 1 && day <= 7
        ? unchecked.weekday(day)
        : 1;
}

/** Whether a locale writes right to left (Arabic, Hebrew, Persian, Urdu, ...). */
export function textDirection(locale: Locale): TextDirection {
    const dir = localeField(locale, "getTextInfo", "textInfo", "direction");
    if (dir === "rtl" || dir === "ltr") return dir;
    // Stryker disable next-line OptionalChaining,StringLiteral: split always gives a first part. The fallback only satisfies the types.
    const language = locale.split("-")[0]?.toLowerCase() ?? "";
    return RTL_LANGUAGES.has(language) ? "rtl" : "ltr";
}

/** The twelve month names, January first. */
export function monthNames(
    locale: Locale,
    style: "long" | "short" | "narrow" = "long",
): readonly string[] {
    const f = new Intl.DateTimeFormat(locale, { month: style, timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, i) => f.format(Date.UTC(2026, i, 1)));
}

/** The seven weekday names, starting on `first` (use {@link weekStart}). */
export function weekdayNames(
    locale: Locale,
    first: Weekday,
    style: "long" | "short" | "narrow" = "short",
): readonly string[] {
    const f = new Intl.DateTimeFormat(locale, { weekday: style, timeZone: "UTC" });
    // 2026-01-05 was a Monday.
    return Array.from({ length: 7 }, (_, i) =>
        f.format(Date.UTC(2026, 0, 5 + ((first - 1 + i) % 7))),
    );
}

/** A date for people, such as "24 grudnia 2026". Never shifted by the device's zone. */
export function formatDate(
    date: ISODate,
    locale: Locale,
    options: Intl.DateTimeFormatOptions = { dateStyle: "long" },
): string {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(
        utcMidnight(date),
    );
}

/** The calendar's caption, such as "December 2026" or "grudzień 2026". */
export function formatMonthYear(year: number, month: number, locale: Locale): string {
    const at = new Date(0);
    at.setUTCFullYear(year, month - 1, 1);
    return new Intl.DateTimeFormat(locale, {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    }).format(at);
}

/** A range the way the locale writes ranges, such as "24–27 Dec 2026". */
export function formatRange(
    range: DateRange,
    locale: Locale,
    options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): string {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).formatRange(
        utcMidnight(range.start),
        utcMidnight(range.end),
    );
}

/**
 * A zoned date and time with its zone shown, such as "24 Dec 2026, 18:00 CET".
 * Returns `null` only if the wall time is rejected by `disambiguation`.
 */
export function formatZoned(
    zoned: ZonedDateTime,
    locale: Locale,
    disambiguation: Disambiguation,
    options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" },
): string | null {
    const instant = toInstant(zoned, disambiguation);
    if (instant === null) return null;
    const text = new Intl.DateTimeFormat(locale, { ...options, timeZone: zoned.timeZone }).format(
        instant,
    );
    if (options.timeZoneName !== undefined) return text;
    // dateStyle and timeStyle can't be combined with timeZoneName, so the zone's short name is appended.
    // Stryker disable next-line OptionalChaining: Intl always gives a timeZoneName part when one is asked for.
    const zoneName = new Intl.DateTimeFormat(locale, {
        timeZone: zoned.timeZone,
        timeZoneName: "short",
    })
        .formatToParts(instant)
        .find((p) => p.type === "timeZoneName")?.value;
    // Stryker disable next-line ConditionalExpression: as above, zoneName is never undefined here.
    return zoneName === undefined ? text : `${text} ${zoneName}`;
}

function utcMidnight(date: ISODate): number {
    return toDayNumber(date) * MS_PER_DAY;
}

/**
 * Reads Intl.Locale week or text info, which newer engines expose as a method
 * (`getWeekInfo()`) and older ones as a getter (`weekInfo`). Neither is in
 * TypeScript's lib yet, so the value is checked at run time instead of cast.
 */
function localeField(locale: Locale, method: string, getter: string, field: string): unknown {
    let l: Intl.Locale;
    try {
        l = new Intl.Locale(locale);
    } catch {
        return undefined;
    }
    const fn: unknown = Reflect.get(l, method);
    const info: unknown =
        // Stryker disable next-line ArrayDeclaration: getWeekInfo and getTextInfo take no arguments.
        typeof fn === "function" ? Reflect.apply(fn, l, []) : Reflect.get(l, getter);
    return typeof info === "object" && info !== null ? Reflect.get(info, field) : undefined;
}
