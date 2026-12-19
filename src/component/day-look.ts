import {
    compareDates,
    isSelectable,
    makeRange,
    monthGrid,
    rangeBetween,
    rangeContains,
    toParts,
    visibleMonth,
    type DateRange,
    type ISODate,
    type PickerConfig,
    type PickerState,
    type RangeDraft,
} from "../core/index.ts";

// What each day cell of the open grid shows, as plain data. The DayCell
// component in Paper has the same states, so this is the bridge between the
// reducer's state and the design.

/** The DayCell state in Paper. Hover is CSS (`:hover`), so it isn't here. */
export type DayLook =
    | "default"
    | "outside"
    | "selected"
    | "range-start"
    | "range-end"
    | "in-range"
    | "preview"
    | "preview-start"
    | "preview-end"
    | "disabled";

/** One cell of the open month grid. */
export interface DayCellModel {
    readonly date: ISODate;
    readonly look: DayLook;
    readonly today: boolean;
    /** The one cell with `tabindex=0` (roving tabindex). */
    readonly focused: boolean;
    /** Whether `PICK` on this day can change anything. */
    readonly selectable: boolean;
}

/** The 42 cells of the visible month, or `null` while the picker is closed. */
export function dayCells(state: PickerState, config: PickerConfig): readonly DayCellModel[] | null {
    const month = visibleMonth(state);
    if (month === null || state.view === null) return null;
    const { year, month: number } = toParts(month);
    const grid = monthGrid(year, number, config.weekStart);
    if (grid === null) return null;
    const focus = state.view.focus;
    const marks = selectionOf(state);
    return grid.map(({ date, inMonth }) => {
        const selectable = isSelectable(date, config.constraints);
        return {
            date,
            look: lookOf(date, inMonth, selectable, marks),
            today: date === config.today,
            focused: date === focus,
            selectable,
        };
    });
}

/** What is chosen so far. While a range waits for its end, `anchor` is the picked start. */
interface Marks {
    readonly range: DateRange | null;
    readonly anchor: ISODate | null;
}

function selectionOf(state: PickerState): Marks {
    if (state.view === null) return NONE;
    switch (state.mode) {
        case "single":
            return day(state.committed);
        case "datetime":
            return day(state.view.date);
        case "range":
            return draftMarks(state.view.draft);
    }
}

const NONE: Marks = { range: null, anchor: null };

function draftMarks(draft: RangeDraft): Marks {
    if (draft.kind === "complete") return { range: draft.range, anchor: null };
    if (draft.kind === "empty") return NONE;
    if (draft.hover === null) return day(draft.start);
    return { range: rangeBetween(draft.start, draft.hover), anchor: draft.start };
}

function day(date: ISODate | null): Marks {
    return date === null ? NONE : { range: makeRange(date, date), anchor: null };
}

function lookOf(date: ISODate, inMonth: boolean, selectable: boolean, marks: Marks): DayLook {
    const { range, anchor } = marks;
    if (range !== null && rangeContains(range, date)) return rangeLook(date, range, anchor);
    // The design mutes days of other months without striking them through.
    if (!inMonth) return "outside";
    return selectable ? "default" : "disabled";
}

/**
 * The look of a day inside `range`. In a preview the picked start stays
 * solid and the hovered day is tinted. The hovered day can lie before the
 * picked start, so it can be either end of `range`. Its band half faces the
 * rest of the range.
 */
function rangeLook(date: ISODate, range: DateRange, anchor: ISODate | null): DayLook {
    if (compareDates(range.start, range.end) === 0) return "selected";
    const end = endOf(date, range);
    if (end === null) return anchor === null ? "in-range" : "preview";
    if (anchor === null || date === anchor) return end;
    return end === "range-start" ? "preview-start" : "preview-end";
}

function endOf(date: ISODate, range: DateRange): "range-start" | "range-end" | null {
    if (date === range.start) return "range-start";
    return date === range.end ? "range-end" : null;
}
