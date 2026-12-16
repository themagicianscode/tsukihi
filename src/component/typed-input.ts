import {
    checkRange,
    wallTimeExists,
    parseTypedDate,
    parseTypedTime,
    rangeBetween,
    type DateConstraints,
    type DatePattern,
    type ISODate,
    type Locale,
    type PickerEvent,
    type PickerState,
    type TimeWords,
    type TimeZone,
} from "../core/index.ts";
import { dateMessage, dateTimeMessage, rangeMessage, timeMessage } from "./messages.ts";

// Typed field text as picker events. The parsers live in the core (typed.ts).
// Here the text becomes a SET event, a clear, or a message for the field.

/** What the locale's typed text needs, read once per locale. */
export interface TypedContext {
    readonly locale: Locale;
    readonly pattern: DatePattern;
    readonly words: TimeWords;
    readonly constraints: DateConstraints;
}

/**
 * What typed text asks for: an event, a clear, nothing yet (a range with one
 * end typed), or a message for field `field` (0 or 1).
 */
export type TypedResult =
    | { readonly kind: "event"; readonly event: PickerEvent }
    | { readonly kind: "clear" }
    | { readonly kind: "wait" }
    | { readonly kind: "message"; readonly field: number; readonly text: string };

const CLEAR: TypedResult = { kind: "clear" };

/** A typed single date. */
export function typedDate(text: string, context: TypedContext): TypedResult {
    if (text.trim() === "") return CLEAR;
    const day = readDay(text, 0, context);
    return typeof day === "string" ? { kind: "event", event: { type: "SET_DATE", day } } : day;
}

/** A typed range from its two fields. Ends in the wrong order swap, as picks do. */
export function typedRange(
    texts: readonly string[],
    context: TypedContext,
    hasValue = false,
): TypedResult {
    const [startText = "", endText = ""] = texts;
    const missing = missingEnd(startText, endText, hasValue);
    if (missing !== null) return missing;
    const start = readDay(startText, 0, context);
    if (typeof start !== "string") return start;
    const end = readDay(endText, 1, context);
    if (typeof end !== "string") return end;
    const range = rangeBetween(start, end);
    const check = checkRange(range, context.constraints);
    if (!check.ok) {
        const text = rangeMessage(check.problem, context.constraints, context.locale);
        return { kind: "message", field: 1, text };
    }
    return { kind: "event", event: { type: "SET_RANGE", range } };
}

/**
 * What an empty end means: both empty clears, one empty waits for the other.
 * With a value already set, an emptied end gets a message instead, so the
 * fields never disagree silently with the value the form submits.
 */
function missingEnd(startText: string, endText: string, hasValue: boolean): TypedResult | null {
    const noStart = startText.trim() === "";
    const noEnd = endText.trim() === "";
    if (noStart && noEnd) return CLEAR;
    if (!(noStart || noEnd)) return null;
    if (!hasValue) return { kind: "wait" };
    const text = noStart ? "Add the start date." : "Add the end date.";
    return { kind: "message", field: noStart ? 0 : 1, text };
}

/**
 * A typed date and time in one field, such as `24/12/2026, 18:00`. The text
 * splits at the first space or comma that leaves a date and a time.
 */
export function typedDateTime(text: string, zone: TimeZone, context: TypedContext): TypedResult {
    if (text.trim() === "") return CLEAR;
    for (const [left, right] of splits(text)) {
        const day = parseTypedDate(left, context.pattern, context.constraints);
        const time = parseTypedTime(right, context.words);
        if (day.ok && time.ok) {
            const value = { date: day.value, time: time.value, timeZone: zone };
            if (!wallTimeExists(value))
                return { kind: "message", field: 0, text: dateTimeMessage("skipped-time") };
            return { kind: "event", event: { type: "SET_DATETIME", value } };
        }
    }
    const problem = firstProblem(text, context);
    if (problem !== null) return problem;
    const day = readDay(text, 0, context);
    if (typeof day !== "string") return day;
    return { kind: "message", field: 0, text: "Add a time, e.g. 18:00." };
}

/** Every split of `text` at a run of spaces or commas, left part first. */
function* splits(text: string): Generator<readonly [string, string]> {
    for (const match of text.matchAll(/[\s,]+/g)) {
        yield [text.slice(0, match.index), text.slice(match.index + match[0].length)];
    }
}

/**
 * The most useful message when no split gave a value: a split where one part
 * reads and the other has a specific problem (a day before `min`, hour 25).
 */
function firstProblem(text: string, context: TypedContext): TypedResult | null {
    for (const [left, right] of splits(text)) {
        const day = parseTypedDate(left, context.pattern, context.constraints);
        const time = parseTypedTime(right, context.words);
        if (day.ok && !time.ok)
            return { kind: "message", field: 0, text: timeMessage(time.problem) };
        if (!day.ok && time.ok && day.problem.kind !== "format") {
            const { pattern, constraints, locale } = context;
            return {
                kind: "message",
                field: 0,
                text: dateMessage(day.problem, pattern, constraints, locale),
            };
        }
    }
    return null;
}

/** The day in `text`, or the message for field `field`. */
function readDay(text: string, field: number, context: TypedContext): ISODate | TypedResult {
    const typed = parseTypedDate(text, context.pattern, context.constraints);
    if (typed.ok) return typed.value;
    const message = dateMessage(
        typed.problem,
        context.pattern,
        context.constraints,
        context.locale,
    );
    return { kind: "message", field, text: message };
}

/** What the field text asks for, by mode. */
export function typedFor(
    state: PickerState,
    texts: readonly string[],
    context: TypedContext,
): TypedResult {
    switch (state.mode) {
        case "single":
            return typedDate(texts[0] ?? "", context);
        case "range":
            return typedRange(texts, context, state.committed !== null);
        case "datetime": {
            const zone = state.view?.timeZone ?? state.committed?.timeZone ?? state.timeZone;
            return typedDateTime(texts[0] ?? "", zone, context);
        }
    }
}

/** The typed-input context from the element's settings. */
export function typedContextOf(
    { locale, pattern, words }: Omit<TypedContext, "constraints">,
    constraints: DateConstraints,
): TypedContext {
    return { locale, pattern, words, constraints };
}
