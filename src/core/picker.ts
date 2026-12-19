import { startOfMonth, type ISODate, type Weekday } from "./date.ts";
import { firstFocus, focusAfter, focusInMonth, type FocusMove } from "./focus.ts";
import { nextDateTime, type DateTimeEvent, type DateTimeState } from "./picker-datetime.ts";
import {
    checkRange,
    isSelectable,
    selectRangeDay,
    type DateConstraints,
    type DateRange,
    type RangeProblem,
} from "./range.ts";

// The picker statechart (docs/picker-statechart.md) as a pure function.
// Date-time mode lives in picker-datetime.ts. Typed text is parsed in
// typed.ts, and a value that parses arrives here as a SET event.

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
      }
    | DateTimeState;

type SingleState = Extract<PickerState, { mode: "single" }>;
type RangeState = Extract<PickerState, { mode: "range" }>;

/** Everything that can happen to the picker. */
export type PickerEvent =
    | { readonly type: "OPEN" }
    | { readonly type: "CANCEL" }
    | { readonly type: "CLEAR" }
    | { readonly type: "DONE" }
    | { readonly type: "PICK"; readonly day: ISODate }
    | { readonly type: "HOVER"; readonly day: ISODate }
    | { readonly type: "MOVE"; readonly move: FocusMove }
    /** The month and year wheel: focus moves to the same day in the month of `month`. */
    | { readonly type: "SHOW_MONTH"; readonly month: ISODate }
    /** A day typed in the field. Commits it when the constraints allow it. */
    | { readonly type: "SET_DATE"; readonly day: ISODate }
    /** A range typed in the fields. Commits it when `checkRange` passes. */
    | { readonly type: "SET_RANGE"; readonly range: DateRange }
    | DateTimeEvent;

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
    if (event.type === "MOVE" || event.type === "SHOW_MONTH")
        return moveFocus(state, focusTarget(state, event, config));
    const closing = closeOrClear(state, event);
    if (closing !== null) return closing;
    if (event.type === "SET_DATE" && state.mode === "single")
        return setDate(state, event.day, config);
    if (event.type === "SET_RANGE" && state.mode === "range")
        return setRange(state, event.range, config);
    switch (state.mode) {
        case "single":
            return nextSingle(state, event, config);
        case "range":
            return nextRange(state, event, config);
        case "datetime":
            return nextDateTime(state, event, config);
    }
}

/**
 * `CANCEL` in any state, and `CLEAR` while closed, or `null` for the other
 * events. A closed `CLEAR` keeps everything but the value, such as a picked
 * time zone.
 */
function closeOrClear(state: PickerState, event: PickerEvent): PickerState | null {
    if (event.type === "CANCEL") return state.view === null ? state : { ...state, view: null };
    if (event.type !== "CLEAR" || state.view !== null) return null;
    return state.committed === null ? state : { ...state, committed: null };
}

/** The first day of the month the grid shows, or `null` while closed. */
export function visibleMonth(state: PickerState): ISODate | null {
    return state.view === null ? null : startOfMonth(state.view.focus);
}

function nextSingle(state: SingleState, event: PickerEvent, config: PickerConfig): SingleState {
    if (state.view === null) {
        if (event.type !== "OPEN") return state;
        return {
            ...state,
            view: { focus: state.committed ?? firstFocus(config) },
        };
    }
    if (event.type === "CLEAR") return { ...state, committed: null };
    if (event.type !== "PICK") return state;
    if (!isSelectable(event.day, config.constraints)) return focusOn(state, state.view, event.day);
    return { ...state, committed: event.day, view: null };
}

function nextRange(state: RangeState, event: PickerEvent, config: PickerConfig): RangeState {
    const { view } = state;
    if (view === null) return event.type === "OPEN" ? openRange(state, config) : state;
    switch (event.type) {
        case "CLEAR":
            return { ...state, committed: null, view: { ...view, draft: EMPTY, problem: null } };
        case "DONE":
            return doneRange(state, view, config);
        case "PICK":
            return pickRange(state, view, event.day, config);
        case "HOVER":
            return hover(state, view, event.day);
        default:
            return state;
    }
}

function setDate(state: SingleState, day: ISODate, config: PickerConfig): SingleState {
    if (!isSelectable(day, config.constraints)) return state;
    return { ...state, committed: day, view: state.view && { focus: day } };
}

function setRange(state: RangeState, range: DateRange, config: PickerConfig): RangeState {
    if (!checkRange(range, config.constraints).ok) return state;
    const draft: RangeDraft = { kind: "complete", range };
    const view = state.view && { focus: range.start, draft, problem: null };
    return { ...state, committed: range, view };
}

/**
 * Commits a complete draft and closes. The constraints can change while the
 * sheet is open (new disabled days), so the draft is checked again here.
 */
function doneRange(state: RangeState, view: RangeView, config: PickerConfig): RangeState {
    const range = draftRange(view.draft);
    if (range === null) return { ...state, view: null };
    const check = checkRange(range, config.constraints);
    if (!check.ok) return { ...state, view: { ...view, problem: check.problem } };
    return { ...state, committed: range, view: null };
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
    if (!isSelectable(day, config.constraints)) return focusOn(state, view, day);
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

/**
 * A refused pick still moves focus to its day. The day has focus in the DOM
 * (disabled days stay focusable), so Enter must not act on another day.
 */
function focusOn<S extends SingleState | RangeState>(
    state: S,
    view: NonNullable<S["view"]>,
    day: ISODate,
): S {
    return view.focus === day ? state : { ...state, view: { ...view, focus: day } };
}

function hover(state: RangeState, view: RangeView, day: ISODate): RangeState {
    const { draft } = view;
    if (draft.kind !== "start" || draft.hover === day) return state;
    return { ...state, view: { ...view, draft: { ...draft, hover: day } } };
}

/** Where a `MOVE` or `SHOW_MONTH` sends focus, or `null` while closed or out of range. */
function focusTarget(
    state: PickerState,
    event: Extract<PickerEvent, { type: "MOVE" | "SHOW_MONTH" }>,
    config: PickerConfig,
): ISODate | null {
    if (state.view === null) return null;
    const { focus } = state.view;
    return event.type === "MOVE"
        ? focusAfter(focus, event.move, config.weekStart)
        : focusInMonth(focus, event.month);
}

/** Moves keyboard focus to `focus`. A range waiting for its end previews up to it. */
function moveFocus(state: PickerState, focus: ISODate | null): PickerState {
    if (state.view === null || focus === null || focus === state.view.focus) return state;
    if (state.mode === "single") return { ...state, view: { ...state.view, focus } };
    if (state.mode === "datetime") {
        // Arrow keys belong to the time field or the zone list while they have focus.
        if (state.view.panel !== "grid") return state;
        return { ...state, view: { ...state.view, focus } };
    }
    const { draft } = state.view;
    const moved: RangeDraft = draft.kind === "start" ? { ...draft, hover: focus } : draft;
    return { ...state, view: { ...state.view, focus, draft: moved } };
}
