import { parseDate, parseTimeZone, type PickerEvent, type PickerState } from "../core/index.ts";
import { gridKey } from "./keys.ts";
import { dayOf } from "./parts.ts";
import type { ZoneSearch } from "./zone-search.ts";

// Small rules for what the panel's clicks and focus mean, kept out of the
// element so it stays short.

/** The events for a click on the panel: a day, a month arrow, a zone, Clear or Done. */
export function clickEvents(
    target: EventTarget | null,
    state: PickerState,
): readonly PickerEvent[] {
    const button = target instanceof Element ? target.closest("button") : null;
    const { date, move, action, panel, zone } = button?.dataset ?? {};
    const day = date === undefined ? null : parseDate(date);
    if (day !== null) return [{ type: "PICK", day }];
    const zoneEvents = zoneClick(panel, zone);
    if (zoneEvents.length > 0) return zoneEvents;
    if (move === "month-prev" || move === "month-next") return monthEvents(move, state);
    if (action === "CLEAR" || action === "DONE") return [{ type: action }];
    return [];
}

/** The zone selector's buttons: the globe, the back arrow and a zone. */
function zoneClick(panel?: string, zone?: string): readonly PickerEvent[] {
    if (panel === "zones" || panel === "time") return [{ type: "PANEL", panel }];
    const timeZone = parseTimeZone(zone ?? "");
    return timeZone === null ? [] : [{ type: "ZONE_PICK", timeZone }];
}

function monthEvents(
    move: "month-prev" | "month-next",
    state: PickerState,
): readonly PickerEvent[] {
    return onGrid(state, { type: "MOVE", move });
}

/**
 * `event` for the grid's focus. The core moves focus only while the grid is
 * the date-time panel in use, so a date-time picker switches to it first.
 */
export function onGrid(state: PickerState, event: PickerEvent): readonly PickerEvent[] {
    const toGrid = state.mode === "datetime" && state.view?.panel !== "grid";
    return toGrid ? [{ type: "PANEL", panel: "grid" }, event] : [event];
}

/** A key on a focused day: moves focus, or picks the day on Enter or Space. */
export function keyEvent(e: KeyboardEvent, state: PickerState, rtl: boolean): PickerEvent | null {
    const focus = state.view?.focus;
    if (dayOf(e.target) === null || focus === undefined) return null;
    const event = gridKey(e, focus, rtl ? "rtl" : "ltr");
    if (event !== null) e.preventDefault();
    return event;
}

/** A pointer over a day previews the range that ends there. */
export function hoverEvent(target: EventTarget | null, state: PickerState): PickerEvent | null {
    const day = dayOf(target);
    return day !== null && state.mode === "range" ? { type: "HOVER", day } : null;
}

/** Focus on the grid or the time field makes it the date-time panel in use. */
export function focusEvent(
    target: EventTarget | null,
    state: PickerState,
    time: HTMLInputElement | null,
): PickerEvent | null {
    if (state.mode !== "datetime" || state.view === null) return null;
    const panel = panelOf(target, time);
    return panel !== null && state.view.panel !== panel ? { type: "PANEL", panel } : null;
}

/**
 * The date-time panel that `target` belongs to. Focus on a button (Done, the
 * month arrows) changes no panel, so a click doesn't re-render under it.
 */
function panelOf(
    target: EventTarget | null,
    time: HTMLInputElement | null,
): "grid" | "time" | null {
    if (target !== null && target === time) return "time";
    return target instanceof HTMLElement && target.classList.contains("day") ? "grid" : null;
}

/** Whether an event opened (`enter`) or closed (`leave`) the zone list. */
export function zoneStep(before: PickerState, after: PickerState): "enter" | "leave" | null {
    const was = zonesOpen(before);
    if (was === zonesOpen(after)) return null;
    return was ? "leave" : "enter";
}

/** Focus follows the zone list: into its search, then back to the globe button. */
export function zoneFocus(
    step: "enter" | "leave" | null,
    panel: HTMLElement,
    search: ZoneSearch | null,
): void {
    if (step === "enter") search?.field.input.focus();
    if (step === "leave") panel.querySelector<HTMLElement>("[data-panel='zones']")?.focus();
}

const zonesOpen = (state: PickerState) =>
    state.mode === "datetime" && state.view?.panel === "zones";

/** The time an open date-time picker shows, to know when the time field needs new text. */
export function timeOf(state: PickerState): string | null {
    return state.mode === "datetime" ? (state.view?.time ?? null) : null;
}

/** Disables or enables every input and button in `root` (a disabled fieldset or form). */
export function disableControls(root: ParentNode, disabled: boolean): void {
    for (const control of root.querySelectorAll("input, button")) {
        control.toggleAttribute("disabled", disabled);
    }
}
