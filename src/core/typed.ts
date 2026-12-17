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
    /** The first separator, for the "Use DD/MM/YYYY" message. */
    readonly separator: string;
    /** The locale's words between and after the fields ("年", "г"), compared as keys. */
    readonly words: readonly string[];
}

/** The words a locale writes in times, compared as keys (lower case, no dots or spaces). */
export interface TimeWords {
    /** AM words; some locales use another word around midnight or noon. */
    readonly am: readonly string[];
    readonly pm: readonly string[];
    /** The other words around and inside times ("h" in French Canada, "hodź" in Upper Sorbian). */
    readonly words: readonly string[];
    /** Whether the 24-hour clock runs from 1 to 24 (`hc-h24`). */
    readonly h24: boolean;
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

type Period = "am" | "pm" | null;

// Direction marks that Intl puts around numbers in RTL locales.
const MARKS = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const DATE = /^(\D*)(\d+)(\D+)(\d+)(\D+)(\d+)(\D*)$/;
const TIME = /^(\D*)(\d{1,2})(?:(\D+)(\d{1,2}))?(\D*)$/;
const OTHER_DIGIT = /(?![0-9])\p{Nd}/gu;
const DIGIT = /\p{Nd}/u;
const HANIDEC = "〇一二三四五六七八九";
const YEAR_FIRST: readonly DateField[] = ["year", "month", "day"];
const NOT_PARSED = { ok: false, problem: { kind: "format" } } as const;

/** The field order, separator and words a locale uses for numeric dates. */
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
    return {
        order,
        // Stryker disable next-line StringLiteral: every locale Intl knows has a separator. "/" is only a fallback.
        separator: literal?.replace(MARKS, "").trim() || "/",
        words: literalKeys(parts),
    };
}

/** The words of the locale's times. Read them once per locale, not per keystroke. */
export function timeWords(locale: Locale): TimeWords {
    const parts = (hour: number, hour12: boolean) =>
        new Intl.DateTimeFormat(locale, {
            hour: "numeric",
            minute: "2-digit",
            hour12,
            timeZone: "UTC",
        }).formatToParts(Date.UTC(2026, 0, 1, hour));
    const period = (hour: number) =>
        // Stryker disable next-line StringLiteral: a 12-hour format always has a dayPeriod part.
        key(clean(parts(hour, true).find((p) => p.type === "dayPeriod")?.value ?? ""));
    const hourCycle = new Intl.DateTimeFormat(locale, {
        hour: "numeric",
        hour12: false,
    }).resolvedOptions().hourCycle;
    return {
        am: [...new Set(["am", period(0), period(9)])],
        pm: [...new Set(["pm", period(12), period(21)])],
        words: [...literalKeys(parts(9, true)), ...literalKeys(parts(21, false))],
        h24: hourCycle === "h24",
    };
}

/**
 * Reads a date the user typed: the pattern's order with the locale's words
 * or any of `. / - space` between the parts, or year first (ISO
 * `2026-12-24`). Digits from other scripts and full-width input count. The
 * day must pass `constraints`.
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
 * locale's AM or PM word. Gives a 24-hour {@link WallTime}.
 */
export function parseTypedTime(text: string, words: TimeWords): Typed<WallTime, TypedTimeProblem> {
    const [compact, marked] = takeDigitPeriod(clean(text).toLowerCase(), words);
    const match = TIME.exec(compact);
    if (match === null) return NOT_PARSED;
    // Stryker disable next-line StringLiteral: the regex sets every group but the minutes. Number("") and Number("0") are both 0.
    const [, before = "", h = "", separator = "", m = "0", after = ""] = match;
    const periods = [...words.am, ...words.pm];
    let period = marked;
    for (const run of [before, separator, after]) {
        const found = consume(key(run), [...periods, ":", ...words.words], periods);
        if (found === undefined) return NOT_PARSED;
        if (found === null) continue;
        // Two AM or PM words ("am 6 pm") are no time.
        if (period !== null) return NOT_PARSED;
        // Stryker disable next-line StringLiteral: wallTime only asks whether the period is "pm".
        period = words.am.includes(found) ? "am" : "pm";
    }
    return wallTime(Number(h), Number(m), period, words.h24);
}

// Some AM and PM words hold digits ("1ka" in Anii), so take them out first.
function takeDigitPeriod(text: string, words: TimeWords): [string, Period] {
    for (const name of ["am", "pm"] as const)
        for (const word of words[name])
            if (DIGIT.test(word) && text.includes(word)) return [text.replace(word, ""), name];
    return [text, null];
}

function wallTime(
    hour: number,
    minute: number,
    period: Period,
    h24: boolean,
): Typed<WallTime, TypedTimeProblem> {
    // Japanese 12-hour clocks run from 0 to 11 ("午後0:30"), others from 1 to 12.
    const [first, last] = period !== null ? [0, 12] : [0, h24 ? 24 : 23];
    // Typed digits are never negative, so only the top of the range can fail.
    if (hour > last) return { ok: false, problem: { kind: "hour-range", first, last } };
    if (minute > 59) return { ok: false, problem: { kind: "minute-range" } };
    const hour24 = period === null ? hour % 24 : (hour % 12) + (period === "pm" ? 12 : 0);
    return { ok: true, value: unchecked.wallTime(`${pad(hour24, 2)}:${pad(minute, 2)}`) };
}

/**
 * Reads `run` as a row of known words, longest first. Gives the last of
 * `periods` it holds, `null` for none, or `undefined` for an unknown word.
 */
function consume(
    run: string,
    known: readonly string[],
    // Stryker disable next-line ArrayDeclaration: a period the text doesn't hold changes nothing.
    periods: readonly string[] = [],
): string | null | undefined {
    const sorted = known.filter((w) => w !== "").sort((a, b) => b.length - a.length);
    let rest = run;
    let period: string | null = null;
    while (rest !== "") {
        const word = sorted.find((w) => rest.startsWith(w));
        if (word === undefined) return undefined;
        if (periods.includes(word)) {
            // Two AM or PM words ("am pm") are no time.
            if (period !== null) return undefined;
            period = word;
        }
        rest = rest.slice(word.length);
    }
    return period;
}

// NFKC turns full-width IME input ("２０２６／１２", "ＰＭ") into ASCII.
function clean(text: string): string {
    return toAsciiDigits(text.normalize("NFKC").replace(MARKS, "")).trim();
}

/** Replaces each decimal digit from another script with 0 to 9. */
function toAsciiDigits(text: string): string {
    // Chinese positional digits (Intl "hanidec") aren't Unicode decimal digits.
    const hanidec = text.replace(/[〇一二三四五六七八九]/gu, (digit) =>
        String(HANIDEC.indexOf(digit)),
    );
    return hanidec.replace(OTHER_DIGIT, (digit) => {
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
    // Stryker disable next-line StringLiteral: the regex sets every group, so the fallbacks only satisfy the types.
    const [, before = "", a = "", s1 = "", b = "", s2 = "", c = "", after = ""] = match;
    for (const run of [before, s1, s2, after])
        if (consume(key(run), pattern.words) === undefined) return null;
    // A four-digit first part is a year, as in ISO 8601. The locale's own
    // year-first order wins (Kyrgyz writes year, day, month).
    const isoLike = a.length === 4 && pattern.order[0] !== "year";
    const order = isoLike ? YEAR_FIRST : pattern.order;
    const values = [a, b, c];
    // Stryker disable next-line StringLiteral: every order holds all three fields.
    const at = (field: DateField) => values[order.indexOf(field)] ?? "";
    const [year, month, day] = [at("year"), at("month"), at("day")];
    if (year.length !== 4 || month.length > 2 || day.length > 2) return null;
    return plausible({ year: Number(year), month: Number(month), day: Number(day) });
}

// After this, `fromParts` fails only for a day past the month's end.
function plausible(parts: DateParts): DateParts | null {
    const { year, month, day } = parts;
    return year < 1 || month < 1 || month > 12 || day < 1 ? null : parts;
}

function literalKeys(parts: readonly Intl.DateTimeFormatPart[]): string[] {
    return parts.flatMap((p) => (p.type === "literal" ? [key(clean(p.value))] : []));
}

/** Lower case, with direction marks, spaces, dots, slashes and dashes removed. */
function key(word: string): string {
    return word
        .replace(MARKS, "")
        .toLowerCase()
        .replace(/[\s./-]/gu, "");
}
