import {
    addDays,
    addMonths,
    compareDates,
    daysFromWeekStart,
    toParts,
    type ISODate,
    type Weekday,
} from "./date.ts";
import { isSelectable, type DateConstraints } from "./range.ts";

/** What the first focus depends on. `PickerConfig` has both. */
interface FocusStart {
    readonly today: ISODate;
    readonly constraints: DateConstraints;
}

/** Where a `MOVE` sends keyboard focus. The header's month buttons send `month-prev` and `month-next`. */
export type FocusMove =
    | "day-prev"
    | "day-next"
    | "week-prev"
    | "week-next"
    | "month-prev"
    | "month-next"
    | "year-prev"
    | "year-next"
    | "week-start"
    | "week-end";

/**
 * Today moved into `min` to `max`, then the nearest day that can be picked:
 * forward first, then back. With none within a year, the moved day, so the
 * grid still opens on the allowed span.
 */
export function firstFocus({ today, constraints }: FocusStart): ISODate {
    const start = clamp(today, constraints);
    return freeDay(start, 1, constraints) ?? freeDay(start, -1, constraints) ?? start;
}

/** The first day from `start` in one direction that can be picked, within a year. */
function freeDay(start: ISODate, step: 1 | -1, constraints: DateConstraints): ISODate | null {
    let day = start;
    // A year is enough: a picker with no free day in a year has bigger problems.
    for (let i = 0; i < 366 && clamp(day, constraints) === day; i += 1) {
        if (isSelectable(day, constraints)) return day;
        const next = addDays(day, step);
        // Stryker disable next-line ConditionalExpression: a null day passes clamp and isSelectable, so freeDay gives null either way.
        if (next === null) return null;
        day = next;
    }
    return null;
}

function clamp(day: ISODate, { min, max }: DateConstraints): ISODate {
    // Stryker disable next-line ConditionalExpression,EqualityOperator: an undefined min compares as "after", and day === min returns the same day.
    if (min !== undefined && compareDates(day, min) < 0) return min;
    // Stryker disable next-line ConditionalExpression,EqualityOperator: as for min, with "before" in place of "after".
    if (max !== undefined && compareDates(day, max) > 0) return max;
    return day;
}

/** The day a key moves focus to, or `null` past years 0001 to 9999. */
export function focusAfter(focus: ISODate, move: FocusMove, weekStart: Weekday): ISODate | null {
    switch (move) {
        case "day-prev":
            return addDays(focus, -1);
        case "day-next":
            return addDays(focus, 1);
        case "week-prev":
            return addDays(focus, -7);
        case "week-next":
            return addDays(focus, 7);
        case "month-prev":
            return addMonths(focus, -1);
        case "month-next":
            return addMonths(focus, 1);
        case "year-prev":
            return addMonths(focus, -12);
        case "year-next":
            return addMonths(focus, 12);
        case "week-start":
            return addDays(focus, -daysFromWeekStart(focus, weekStart));
        case "week-end":
            return addDays(focus, 6 - daysFromWeekStart(focus, weekStart));
    }
}

/**
 * The focused day moved into the month of `month`, clamped to its length
 * (31 January in February is the 28th or 29th). `null` past years 0001 to 9999.
 */
export function focusInMonth(focus: ISODate, month: ISODate): ISODate | null {
    const from = toParts(focus);
    const to = toParts(month);
    return addMonths(focus, (to.year - from.year) * 12 + (to.month - from.month));
}
