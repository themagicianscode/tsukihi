import { addDays, daysFromWeekStart, fromParts, type ISODate, type Weekday } from "./date.ts";

/** One cell of a month grid. */
export interface GridDay {
    readonly date: ISODate;
    /** Whether the day belongs to the month shown (false for leading/trailing days). */
    readonly inMonth: boolean;
}

/**
 * The days to show for `month` (1 to 12) of `year`: whole weeks starting on
 * `weekStart`, padded with days from the neighbouring months. Always 6 weeks
 * (42 days), so the picker's height never jumps between months.
 * Returns `null` when the month is out of range.
 */
export function monthGrid(
    year: number,
    month: number,
    weekStart: Weekday,
): readonly GridDay[] | null {
    const first = fromParts({ year, month, day: 1 });
    if (first === null) return null;
    const lead = daysFromWeekStart(first, weekStart);
    const gridStart = addDays(first, -lead);
    if (gridStart === null) return null;
    const days: GridDay[] = [];
    for (let i = 0; i < 42; i += 1) {
        const date = addDays(gridStart, i);
        if (date === null) return null;
        const m = Number(date.slice(5, 7));
        days.push({ date, inMonth: m === month });
    }
    return days;
}
