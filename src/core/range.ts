import { unchecked, type DateRange } from "./brand.ts";
import { addDays, compareDates, daysBetween, type ISODate } from "./date.ts";

export type { DateRange } from "./brand.ts";

/** Limits on which days can be picked. Every field is optional. */
export interface DateConstraints {
    /** Earliest selectable day, inclusive. */
    readonly min?: ISODate;
    /** Latest selectable day, inclusive. */
    readonly max?: ISODate;
    /** Days that can't be picked, such as holidays or booked nights. */
    readonly disabled?: ReadonlySet<ISODate> | ((date: ISODate) => boolean);
    /**
     * Whether a range may contain disabled days between its ends.
     * Defaults to `false`: a hotel stay can't span a booked night.
     */
    readonly allowDisabledInside?: boolean;
}

/** Why a day or range was refused. */
export type RangeProblem =
    "before-min" | "after-max" | "disabled-start" | "disabled-end" | "disabled-inside";

export type RangeCheck =
    { readonly ok: true } | { readonly ok: false; readonly problem: RangeProblem };

/** A range from two dates, or `null` when `end` is before `start`. The only way to build a {@link DateRange}. */
export function makeRange(start: ISODate, end: ISODate): DateRange | null {
    return compareDates(start, end) <= 0 ? unchecked.range(start, end) : null;
}

/** A range from two dates in either order. */
export function rangeBetween(a: ISODate, b: ISODate): DateRange {
    return compareDates(a, b) <= 0 ? unchecked.range(a, b) : unchecked.range(b, a);
}

/** Number of days in the range, counting both ends (a one-day range is 1). */
export function rangeLength(range: DateRange): number {
    return daysBetween(range.start, range.end) + 1;
}

/** Whether `date` falls within the range, ends included. */
export function rangeContains(range: DateRange, date: ISODate): boolean {
    return compareDates(range.start, date) <= 0 && compareDates(date, range.end) <= 0;
}

/** Whether `date` is disabled by the constraints' `disabled` rule. */
export function isDisabled(date: ISODate, constraints: DateConstraints): boolean {
    const rule = constraints.disabled;
    if (rule === undefined) return false;
    return typeof rule === "function" ? rule(date) : rule.has(date);
}

/** Why a single day can't be picked under the constraints. */
export type DayProblem = "before-min" | "after-max" | "disabled";

/** The reason a single day can't be picked, or `null` when it can. */
export function dayProblem(date: ISODate, constraints: DateConstraints): DayProblem | null {
    if (constraints.min !== undefined && compareDates(date, constraints.min) < 0)
        return "before-min";
    if (constraints.max !== undefined && compareDates(date, constraints.max) > 0)
        return "after-max";
    return isDisabled(date, constraints) ? "disabled" : null;
}

/** Whether a single day can be picked under the constraints. */
export function isSelectable(date: ISODate, constraints: DateConstraints): boolean {
    return dayProblem(date, constraints) === null;
}

/** Checks a whole range against the constraints and names the first problem. */
export function checkRange(range: DateRange, constraints: DateConstraints): RangeCheck {
    const problem = boundsProblem(range, constraints) ?? insideProblem(range, constraints);
    return problem === null ? { ok: true } : fail(problem);
}

function boundsProblem(
    { start, end }: DateRange,
    constraints: DateConstraints,
): RangeProblem | null {
    if (constraints.min !== undefined && compareDates(start, constraints.min) < 0)
        return "before-min";
    if (constraints.max !== undefined && compareDates(end, constraints.max) > 0) return "after-max";
    if (isDisabled(start, constraints)) return "disabled-start";
    if (isDisabled(end, constraints)) return "disabled-end";
    return null;
}

function insideProblem(range: DateRange, constraints: DateConstraints): RangeProblem | null {
    if (constraints.allowDisabledInside === true || constraints.disabled === undefined) return null;
    for (const day of daysInside(range)) {
        if (isDisabled(day, constraints)) return "disabled-inside";
    }
    return null;
}

/**
 * The selection after the user picks `date`, the way a range picker works:
 * no selection or a finished range → start a new range at `date`;
 * a start only → finish the range, swapping ends if `date` is earlier.
 */
export type RangeSelection =
    | { readonly kind: "empty" }
    | { readonly kind: "start"; readonly start: ISODate }
    | { readonly kind: "complete"; readonly range: DateRange };

export function selectRangeDay(selection: RangeSelection, date: ISODate): RangeSelection {
    if (selection.kind !== "start") return { kind: "start", start: date };
    return { kind: "complete", range: rangeBetween(selection.start, date) };
}

function fail(problem: RangeProblem): RangeCheck {
    return { ok: false, problem };
}

/** Days strictly between the range's ends. */
function* daysInside(range: DateRange): Generator<ISODate> {
    const total = daysBetween(range.start, range.end);
    // Stryker disable next-line EqualityOperator: checkRange tests the end day before it reads the days inside.
    for (let offset = 1; offset < total; offset += 1) {
        const day = addDaysUnchecked(range.start, offset);
        yield day;
    }
}

function addDaysUnchecked(date: ISODate, days: number): ISODate {
    const result = addDays(date, days);
    // Days between two valid dates are always valid, so this can't happen.
    // Stryker disable next-line ConditionalExpression,StringLiteral: unreachable, as said above.
    if (result === null)
        // Stryker disable next-line all: unreachable, as said above.
        throw new RangeError("unreachable: day inside a valid range is out of range");
    return result;
}
