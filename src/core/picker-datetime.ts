import type { ISODate } from "./date.ts";
import { firstFocus } from "./focus.ts";
import type { PickerConfig, PickerEvent, SingleView } from "./picker.ts";
import { isSelectable } from "./range.ts";
import { wallTimeExists, type TimeZone, type WallTime, type ZonedDateTime } from "./zone.ts";

/** The part of an open date-time picker that has keyboard focus. */
export type DateTimePanel = "grid" | "time" | "zones";

/** Why `DONE` didn't commit a date and time. */
export type DateTimeProblem = "no-day" | "no-time" | "skipped-time";

/** What an open date-time picker shows. The value commits only on `DONE`. */
export interface DateTimeView extends SingleView {
    readonly date: ISODate | null;
    readonly time: WallTime | null;
    readonly timeZone: TimeZone;
    readonly panel: DateTimePanel;
    readonly problem: DateTimeProblem | null;
}

/** A closed or open date-time picker. */
export interface DateTimeState {
    readonly mode: "datetime";
    readonly committed: ZonedDateTime | null;
    /** The zone for a new value, normally the user's own. */
    readonly timeZone: TimeZone;
    /** Whether the user can change the zone. Off by default: the zone only shows. */
    readonly zoneSelector: boolean;
    readonly view: DateTimeView | null;
}

/** Date-time mode's own events, on top of the shared ones. */
export type DateTimeEvent =
    | { readonly type: "TIME"; readonly time: WallTime }
    /** A date and time typed in the fields. Commits it when the day is allowed and the time exists. */
    | { readonly type: "SET_DATETIME"; readonly value: ZonedDateTime }
    /** `zones` opens the zone list, and only with the zone selector on. */
    | { readonly type: "PANEL"; readonly panel: DateTimePanel }
    | { readonly type: "ZONE_PICK"; readonly timeZone: TimeZone };

/** A closed date-time picker that holds `committed` and starts new values in `timeZone`. */
export function dateTimePicker(
    timeZone: TimeZone,
    zoneSelector: boolean,
    committed: ZonedDateTime | null = null,
): DateTimeState {
    return { mode: "datetime", committed, timeZone, zoneSelector, view: null };
}

/** The date-time picker's state after `event`. `nextPicker` calls it. */
export function nextDateTime(
    state: DateTimeState,
    event: PickerEvent,
    config: PickerConfig,
): DateTimeState {
    const { view } = state;
    if (event.type === "SET_DATETIME") return setDateTime(state, event.value, config);
    if (view === null) return event.type === "OPEN" ? openDateTime(state, config) : state;
    if (event.type === "DONE") return done(state, view, config);
    const changes = event.type === "CLEAR" ? CLEARED : editOf(state, view, event, config);
    if (changes === null) return state;
    const committed = event.type === "CLEAR" ? null : state.committed;
    return { ...state, committed, view: { ...view, problem: null, ...changes } };
}

const CLEARED: Partial<DateTimeView> = { date: null, time: null, panel: "grid" };

/** What an editing event changes in the view, or `null` when it changes nothing. */
function editOf(
    state: DateTimeState,
    view: DateTimeView,
    event: PickerEvent,
    config: PickerConfig,
): Partial<DateTimeView> | null {
    switch (event.type) {
        case "PICK":
            return isSelectable(event.day, config.constraints)
                ? { focus: event.day, date: event.day, panel: "grid" }
                : refusedPick(view, event.day);
        case "TIME":
            return event.time === view.time ? null : { time: event.time };
        case "PANEL":
            return canShow(state, view, event.panel) ? { panel: event.panel } : null;
        case "ZONE_PICK":
            return view.panel === "zones" ? { timeZone: event.timeZone, panel: "time" } : null;
        default:
            return null;
    }
}

/** A refused pick moves focus only: the DOM focus is on that day already. */
function refusedPick(view: DateTimeView, day: ISODate): Partial<DateTimeView> | null {
    return view.focus === day ? null : { focus: day };
}

/** Whether `PANEL` moves to `panel`: a change, and the zone list only when it is on. */
function canShow(state: DateTimeState, view: DateTimeView, panel: DateTimePanel): boolean {
    return panel !== view.panel && (panel !== "zones" || state.zoneSelector);
}

function openDateTime(state: DateTimeState, config: PickerConfig): DateTimeState {
    const { committed } = state;
    const view: DateTimeView = {
        focus: committed?.date ?? firstFocus(config),
        // A day that stopped being allowed since the commit can't be committed again.
        date:
            committed !== null && isSelectable(committed.date, config.constraints)
                ? committed.date
                : null,
        time: committed?.time ?? null,
        timeZone: committed?.timeZone ?? state.timeZone,
        panel: "grid",
        problem: null,
    };
    return { ...state, view };
}

function setDateTime(
    state: DateTimeState,
    value: ZonedDateTime,
    config: PickerConfig,
): DateTimeState {
    if (!isSelectable(value.date, config.constraints) || !wallTimeExists(value)) return state;
    const { view } = state;
    const shown = view && { ...view, ...value, focus: value.date, problem: null };
    return { ...state, committed: value, view: shown };
}

function done(state: DateTimeState, view: DateTimeView, config: PickerConfig): DateTimeState {
    const result = commitOf(view, config);
    if (typeof result === "string") return { ...state, view: { ...view, problem: result } };
    return { ...state, committed: result, view: null };
}

/**
 * The value `DONE` commits, or why it can't. A day that stopped being
 * allowed since it was picked (new disabled days) counts as no day.
 */
function commitOf(
    { date, time, timeZone }: DateTimeView,
    config: PickerConfig,
): ZonedDateTime | DateTimeProblem {
    if (date === null || !isSelectable(date, config.constraints)) return "no-day";
    if (time === null) return "no-time";
    const zoned = { date, time, timeZone };
    return wallTimeExists(zoned) ? zoned : "skipped-time";
}
