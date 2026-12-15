import {
    addDays,
    addMonths,
    compareDates,
    daysFromWeekStart,
    startOfMonth,
    type ISODate,
    type Weekday,
} from "./date.ts";
import {
    checkRange,
    isSelectable,
    selectRangeDay,
    type DateConstraints,
    type DateRange,
    type RangeProblem,
} from "./range.ts";

// The picker statechart (docs/picker-statechart.md) as a pure function.
// Date-time mode and typed input come in a later change.

/** Settings that stay fixed while the picker runs. */
export interface PickerConfig {
    readonly constraints: DateConstraints;
    /** Today in the user's zone. The core never reads the clock. */
    readonly today: ISODate;
    readonly weekStart: Weekday;
    /**
     * `true` on desktop: a range closes on its second pick. `false` on the
     * phone sheet, where the range waits for `DONE`.
     */
    readonly closeOnComplete: boolean;
}

/**
 * The range in progress while a range picker is open. In `start`, `hover`
 * is the day under the pointer or keyboard: the preview band's other end.
 */
export type RangeDraft =
    | { readonly kind: "empty" }
    | { readonly kind: "start"; readonly start: ISODate; readonly hover: ISODate | null }
    | { readonly kind: "complete"; readonly range: DateRange };

/** What an open single-date picker shows. One `focus` makes exactly one day focusable. */
export interface SingleView {
    readonly focus: ISODate;
}

/** What an open range picker shows. */
export interface RangeView extends SingleView {
    readonly draft: RangeDraft;
    /** Why the last pick was refused, shown as a message under the grid. */
    readonly problem: RangeProblem | null;
}

/**
 * The picker's state. `view` is `null` while closed. `committed` is what the
 * form submits. It changes only on a commit or `CLEAR`, so while the picker
 * is open it is also the value that `CANCEL` restores. The visible month is
 * always `startOfMonth(view.focus)`.
 */
export type PickerState =
    | {
          readonly mode: "single";
          readonly committed: ISODate | null;
          readonly view: SingleView | null;
      }
    | {
          readonly mode: "range";
          readonly committed: DateRange | null;
          readonly view: RangeView | null;
      };

type SingleState = Extract<PickerState, { mode: "single" }>;
type RangeState = Extract<PickerState, { mode: "range" }>;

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

/** Everything that can happen to the picker. */
export type PickerEvent =
    | { readonly type: "OPEN" }
    | { readonly type: "CANCEL" }
    | { readonly type: "CLEAR" }
    | { readonly type: "DONE" }
    | { readonly type: "PICK"; readonly day: ISODate }
    | { readonly type: "HOVER"; readonly day: ISODate }
    | { readonly type: "MOVE"; readonly move: FocusMove };

const EMPTY: RangeDraft = { kind: "empty" };

/** A closed single-date picker holding `committed`. */
export function singlePicker(committed: ISODate | null = null): PickerState {
    return { mode: "single", committed, view: null };
}

/** A closed range picker holding `committed`. */
export function rangePicker(committed: DateRange | null = null): PickerState {
    return { mode: "range", committed, view: null };
}

/** The state after `event`. Events that don't apply return `state` unchanged. */
export function nextPicker(
    state: PickerState,
    event: PickerEvent,
    config: PickerConfig,
): PickerState {
    if (event.type === "MOVE") return moveFocus(state, event.move, config.weekStart);
    if (event.type === "CANCEL") return state.view === null ? state : { ...state, view: null };
    return state.mode === "single"
        ? nextSingle(state, event, config)
        : nextRange(state, event, config);
}

/** The first day of the month the grid shows, or `null` while closed. */
export function visibleMonth(state: PickerState): ISODate | null {
    return state.view === null ? null : startOfMonth(state.view.focus);
}

function nextSingle(state: SingleState, event: PickerEvent, config: PickerConfig): SingleState {
    if (state.view === null) {
        if (event.type !== "OPEN") return state;
        return { ...state, view: { focus: state.committed ?? firstFocus(config) } };
    }
    if (event.type === "CLEAR") return { ...state, committed: null };
    if (event.type !== "PICK" || !isSelectable(event.day, config.constraints)) return state;
    return { ...state, committed: event.day, view: null };
}

function nextRange(state: RangeState, event: PickerEvent, config: PickerConfig): RangeState {
    const { view } = state;
    if (view === null) return event.type === "OPEN" ? openRange(state, config) : state;
    switch (event.type) {
        case "CLEAR":
            return { ...state, committed: null, view: { ...view, draft: EMPTY, problem: null } };
        case "DONE":
            return {
                committed: draftRange(view.draft) ?? state.committed,
                mode: "range",
                view: null,
            };
        case "PICK":
            return pickRange(state, view, event.day, config);
        case "HOVER":
            return hover(state, view, event.day);
        default:
            return state;
    }
}

function draftRange(draft: RangeDraft): DateRange | null {
    return draft.kind === "complete" ? draft.range : null;
}

function openRange(state: RangeState, config: PickerConfig): RangeState {
    const { committed } = state;
    const draft: RangeDraft = committed === null ? EMPTY : { kind: "complete", range: committed };
    const focus = committed?.start ?? firstFocus(config);
    return { ...state, view: { focus, draft, problem: null } };
}

function pickRange(
    state: RangeState,
    view: RangeView,
    day: ISODate,
    config: PickerConfig,
): RangeState {
    if (!isSelectable(day, config.constraints)) return state;
    const selection = selectRangeDay(view.draft, day);
    if (selection.kind === "start") {
        return {
            ...state,
            view: { focus: day, draft: { ...selection, hover: null }, problem: null },
        };
    }
    if (selection.kind !== "complete") return state;
    const check = checkRange(selection.range, config.constraints);
    if (!check.ok) return { ...state, view: { ...view, problem: check.problem } };
    if (config.closeOnComplete) return { ...state, committed: selection.range, view: null };
    return { ...state, view: { focus: day, draft: selection, problem: null } };
}

function hover(state: RangeState, view: RangeView, day: ISODate): RangeState {
    const { draft } = view;
    if (draft.kind !== "start" || draft.hover === day) return state;
    return { ...state, view: { ...view, draft: { ...draft, hover: day } } };
}

/**
 * Today moved into `min` to `max`, then the nearest day that can be picked:
 * forward first, then back. With none within a year, the moved day, so the
 * grid still opens on the allowed span.
 */
function firstFocus({ today, constraints }: PickerConfig): ISODate {
    const start = clamp(today, constraints);
    return freeDay(start, 1, constraints) ?? freeDay(start, -1, constraints) ?? start;
}

/** The first day from `start` in one direction that can be picked, within a year. */
function freeDay(start: ISODate, step: 1 | -1, constraints: DateConstraints): ISODate | null {
    let day: ISODate | null = start;
    // A year is enough: a picker with no free day in a year has bigger problems.
    for (let i = 0; i < 366 && day !== null && clamp(day, constraints) === day; i += 1) {
        if (isSelectable(day, constraints)) return day;
        day = addDays(day, step);
    }
    return null;
}

function clamp(day: ISODate, { min, max }: DateConstraints): ISODate {
    if (min !== undefined && compareDates(day, min) < 0) return min;
    if (max !== undefined && compareDates(day, max) > 0) return max;
    return day;
}

/** Moves keyboard focus. A range waiting for its end previews up to the new focus. */
function moveFocus(state: PickerState, move: FocusMove, weekStart: Weekday): PickerState {
    if (state.view === null) return state;
    const focus = focusAfter(state.view.focus, move, weekStart) ?? state.view.focus;
    if (focus === state.view.focus) return state;
    if (state.mode === "single") return { ...state, view: { focus } };
    const { draft } = state.view;
    const moved: RangeDraft = draft.kind === "start" ? { ...draft, hover: focus } : draft;
    return { ...state, view: { ...state.view, focus, draft: moved } };
}

/** The day a key moves focus to, or `null` past years 0001 to 9999. */
function focusAfter(focus: ISODate, move: FocusMove, weekStart: Weekday): ISODate | null {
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
