import {
    formatDate,
    monthNames,
    type DateConstraints,
    type DatePattern,
    type DateTimeProblem,
    type Locale,
    type RangeProblem,
    type TypedDateProblem,
    type TypedTimeProblem,
} from "../core/index.ts";

// The words under a field or the grid. Each message says what to do, in the
// copy style of docs/picker-statechart.md: "Pick 15 December 2026 or later."
// The text is English for now. Dates and month names follow the locale.

const FIELD_LETTERS = { day: "DD", month: "MM", year: "YYYY" } as const;
const EXAMPLE = { day: "24", month: "12", year: "2026" } as const;

/** The field placeholder, such as `DD/MM/YYYY` or `YYYY/MM/DD`. */
export function placeholderOf(pattern: DatePattern): string {
    return pattern.order.map((f) => FIELD_LETTERS[f]).join(pattern.separator);
}

/** Why typed date text was refused, as a sentence. */
export function dateMessage(
    problem: TypedDateProblem,
    pattern: DatePattern,
    constraints: DateConstraints,
    locale: Locale,
): string {
    switch (problem.kind) {
        case "format": {
            const example = pattern.order.map((f) => EXAMPLE[f]).join(pattern.separator);
            return `Use ${placeholderOf(pattern)}, e.g. ${example}.`;
        }
        case "no-such-day": {
            const month = monthNames(locale)[problem.month - 1] ?? String(problem.month);
            return `${month} has ${problem.days} days in ${problem.year}.`;
        }
        default:
            return dayMessage(problem.kind, constraints, locale);
    }
}

/** Why a day can't be picked, as a sentence. */
function dayMessage(
    kind: "before-min" | "after-max" | "disabled",
    { min, max }: DateConstraints,
    locale: Locale,
): string {
    if (kind === "before-min" && min !== undefined)
        return `Pick ${formatDate(min, locale)} or later.`;
    if (kind === "after-max" && max !== undefined)
        return `Pick ${formatDate(max, locale)} or earlier.`;
    return "That day can't be picked. Pick another day.";
}

/** Why typed time text was refused, as a sentence. */
export function timeMessage(problem: TypedTimeProblem): string {
    switch (problem.kind) {
        case "format":
            return "Use HH:MM, e.g. 18:00.";
        case "hour-range": {
            const pad = problem.first === 0 ? 2 : 1;
            const first = String(problem.first).padStart(pad, "0");
            return `Hours go from ${first} to ${problem.last}.`;
        }
        case "minute-range":
            return "Minutes go from 00 to 59.";
    }
}

/** Why the range pick was refused, as a sentence. */
export function rangeMessage(
    problem: RangeProblem,
    constraints: DateConstraints,
    locale: Locale,
): string {
    if (problem === "disabled-inside")
        return "The dates can't include a day that is not available.";
    if (problem === "before-min" || problem === "after-max")
        return dayMessage(problem, constraints, locale);
    return dayMessage("disabled", constraints, locale);
}

const DATE_TIME_MESSAGES: Readonly<Record<DateTimeProblem, string>> = {
    "no-day": "Pick a day.",
    "no-time": "Set a time.",
    "skipped-time": "The clocks skip that time on that day. Pick another time.",
};

/** Why Done didn't commit a date and time, as a sentence. */
export function dateTimeMessage(problem: DateTimeProblem): string {
    return DATE_TIME_MESSAGES[problem];
}

/** The zone selector's words. */
export const ZONE_WORDS = {
    title: "Time zone",
    back: "Back to the time",
    open: "Change time zone",
    search: "Search zones",
    placeholder: "City or region",
    current: "Current",
    all: "All zones",
    results: (text: string) => `Results for “${text}”`,
    none: (text: string) => `No zones match “${text}”.`,
} as const;

/** The phone sheet summary's note: the nights in a range, or what is missing. */
export function nightsText(nights: number | null): string {
    if (nights === null) return "Pick the end date.";
    return `${nights} night${nights === 1 ? "" : "s"}`;
}
