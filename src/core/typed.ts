import { unchecked } from "./brand.ts";
import { daysInMonth, fromParts, pad, type DateParts, type ISODate } from "./date.ts";
import type { Locale } from "./format.ts";
import { dayProblem, type DateConstraints, type DayProblem } from "./range.ts";
import type { WallTime } from "./zone.ts";

/** A date field in the order the locale writes it. */
export type DateField = "day" | "month" | "year";

/** How a locale writes a numeric date: `["day", "month", "year"]` and `/` for en-GB. */
export interface DatePattern {
    readonly order: readonly DateField[];
    readonly separator: string;
    /** Text after the year, such as " г." in Bulgarian, compared without dots or spaces. */
    readonly suffix: string;
}

/** The words a locale writes in a 12-hour time, lower case and without dots or spaces. */
export interface TimeWords {
    /** The AM word with any other words around the time ("ч. am" in Bulgarian). */
    readonly am: string;
    readonly pm: string;
    /** The words between hour and minute, such as "h" in French Canada. */
    readonly separator: string;
    /** The words around a 24-hour time, such as "hodź" in Upper Sorbian. */
    readonly plain: string;
}

/**
 * Why typed date text isn't a date the picker accepts. The component turns
 * it into a message, with the pattern and constraints it already holds.
 */
export type TypedDateProblem =
    /** "Use DD/MM/YYYY, e.g. 24/12/2026." */
    | { readonly kind: "format" }
    /** "February has 28 days in 2026." */
    | {
          readonly kind: "no-such-day";
          readonly year: number;
          readonly month: number;
          readonly days: number;
      }
    /** "Pick 15 December 2026 or later." */
    | { readonly kind: DayProblem };

/** Why typed time text isn't a time. */
export type TypedTimeProblem =
    | { readonly kind: "format" }
    /** "Hours go from 00 to 23." or "Hours go from 1 to 12." */
    | { readonly kind: "hour-range"; readonly first: number; readonly last: number }
    /** "Minutes go from 00 to 59." */
    | { readonly kind: "minute-range" };

/** The result of reading typed text: a value, or the reason it isn't one. */
export type Typed<T, P> =
    { readonly ok: true; readonly value: T } | { readonly ok: false; readonly problem: P };

// Direction marks that Intl puts around numbers in RTL locales.
const MARKS = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const DATE = /^(\d+)[\s./-]+(\d+)[\s./-]+(\d+)(\D*)$/;
const TIME = /^(\D*)(\d{1,2})(?:(\D+)(\d{1,2}))?(\D*)$/;
const OTHER_DIGIT = /(?![0-9])\p{Nd}/gu;
const DIGIT = /\p{Nd}/u;
const YEAR_FIRST: readonly DateField[] = ["year", "month", "day"];
const NOT_PARSED = { ok: false, problem: { kind: "format" } } as const;

/** The field order and separator a locale uses for numeric dates. */
export function datePattern(locale: Locale): DatePattern {
    // Typed years are Gregorian, also where the locale's own calendar isn't
    // (Thai Buddhist, Persian).
    const parts = new Intl.DateTimeFormat(locale, {
        calendar: "gregory",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "UTC",
    }).formatToParts(Date.UTC(2026, 11, 24));
    const order = parts.flatMap((p) =>
        p.type === "day" || p.type === "month" || p.type === "year" ? [p.type] : [],
    );
    const literal = parts.find((p) => p.type === "literal")?.value;
    const last = parts.at(-1);
    return {
        order,
        separator: literal?.replace(MARKS, "").trim() || "/",
        suffix: last?.type === "literal" ? wordKey(last.value) : "",
    };
}

/** The words of the locale's 12-hour times. Read them once per locale, not per keystroke. */
export function timeWords(locale: Locale): TimeWords {
    const parts = (hour: number, hour12: boolean) => {
        const format = new Intl.DateTimeFormat(locale, {
            hour: "numeric",
            minute: "2-digit",
            hour12,
            timeZone: "UTC",
        });
        const [, before = "", , separator = "", , after = ""] =
            TIME.exec(clean(format.format(Date.UTC(2026, 0, 1, hour)))) ?? [];
        return { words: wordKey(before + after), separator: wordKey(separator) };
    };
    const am = parts(9, true);
    return {
        am: am.words,
        pm: parts(21, true).words,
        separator: am.separator,
        plain: parts(21, false).words,
    };
}

/**
 * Reads a date the user typed: the pattern's order with any of `. / - space`
 * between the parts, or year first (ISO `2026-12-24`). Digits from other
 * scripts (Arabic-Indic, full width) count. The day must pass `constraints`.
 */
export function parseTypedDate(
    text: string,
    pattern: DatePattern,
    constraints: DateConstraints,
): Typed<ISODate, TypedDateProblem> {
    const fields = dateFields(clean(text), pattern);
    if (fields === null) return NOT_PARSED;
    const date = fromParts(fields);
    if (date === null) {
        const { year, month } = fields;
        const days = daysInMonth(year, month);
        return { ok: false, problem: { kind: "no-such-day", year, month, days } };
    }
    const kind = dayProblem(date, constraints);
    return kind === null ? { ok: true, value: date } : { ok: false, problem: { kind } };
}

/**
 * Reads a time the user typed: `18:30`, `9`, `9.05`, or 12-hour with the
 * locale's AM or PM word before or after it. Gives a 24-hour {@link WallTime}.
 */
export function parseTypedTime(text: string, words: TimeWords): Typed<WallTime, TypedTimeProblem> {
    const match = TIME.exec(clean(text));
    if (match === null) return NOT_PARSED;
    const [, before = "", h = "", separator = "", m = "0", after = ""] = match;
    const sep = wordKey(separator);
    // "" stands for a dot or a space.
    if (sep !== "" && sep !== ":" && sep !== words.separator) return NOT_PARSED;
    // Some locales write the word first ("오후 6:05"), others last ("6:05 PM").
    const period = dayPeriod(before + after, words);
    if (period === undefined) return NOT_PARSED;
    const hour = Number(h);
    const minute = Number(m);
    const problem = timeProblem(hour, minute, period !== null);
    if (problem !== null) return { ok: false, problem };
    const hour24 = period === null ? hour : (hour % 12) + (period === "pm" ? 12 : 0);
    return { ok: true, value: unchecked.wallTime(`${pad(hour24, 2)}:${pad(minute, 2)}`) };
}

function timeProblem(hour: number, minute: number, twelve: boolean): TypedTimeProblem | null {
    // Japanese 12-hour clocks run from 0 to 11 ("午後0:30"), others from 1 to 12.
    const [first, last] = twelve ? [0, 12] : [0, 23];
    if (hour < first || hour > last) return { kind: "hour-range", first, last };
    return minute > 59 ? { kind: "minute-range" } : null;
}

// NFKC turns full-width IME input ("２０２６／１２", "ＰＭ") into ASCII.
function clean(text: string): string {
    return toAsciiDigits(text.normalize("NFKC").replace(MARKS, "")).trim();
}

/** Replaces each decimal digit from another script with 0 to 9. */
function toAsciiDigits(text: string): string {
    return text.replace(OTHER_DIGIT, (digit) => {
        const code = digit.codePointAt(0) ?? 0;
        // Unicode keeps decimal digits in runs of ten, zero first, and some
        // runs sit next to each other (mathematical digits). So the value is
        // the distance from the start of the whole block, modulo ten.
        let start = code;
        while (DIGIT.test(String.fromCodePoint(start - 1))) start -= 1;
        return String((code - start) % 10);
    });
}

function dateFields(text: string, pattern: DatePattern): DateParts | null {
    const match = DATE.exec(text);
    if (match === null) return null;
    // A four-digit first part is a year, as in ISO 8601.
    // The locale's own year-first order wins (Kyrgyz writes year, day, month).
    const isoLike = match[1]?.length === 4 && pattern.order[0] !== "year";
    const order = isoLike ? YEAR_FIRST : pattern.order;
    const at = (field: DateField) => match[order.indexOf(field) + 1] ?? "";
    const [year, month, day] = [at("year"), at("month"), at("day")];
    const tail = wordKey(match[4] ?? "");
    if (tail !== "" && tail !== pattern.suffix) return null;
    if (year.length !== 4 || month.length > 2 || day.length > 2) return null;
    return plausible({ year: Number(year), month: Number(month), day: Number(day) });
}

// After this, `fromParts` fails only for a day past the month's end.
function plausible(parts: DateParts): DateParts | null {
    const { year, month, day } = parts;
    return year < 1 || month < 1 || month > 12 || day < 1 ? null : parts;
}

/** `null` for no AM or PM word, `undefined` for a word that is neither. */
function dayPeriod(word: string, words: TimeWords): "am" | "pm" | null | undefined {
    const w = wordKey(word);
    if (w === "" || w === words.plain) return null;
    if (w === "am" || w === words.am) return "am";
    if (w === "pm" || w === words.pm) return "pm";
    return undefined;
}

function wordKey(word: string): string {
    return word.toLowerCase().replace(/[\s.]/gu, "");
}
