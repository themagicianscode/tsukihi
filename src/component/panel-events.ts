import { parseDate, type PickerEvent, type PickerState } from "../core/index.ts";

// Small rules for what the panel's clicks and focus mean, kept out of the
// element so it stays short.

/** The events for a click on the panel: a day, a month arrow, Clear or Done. */
export function clickEvents(
    target: EventTarget | null,
    state: PickerState,
): readonly PickerEvent[] {
    const button = target instanceof Element ? target.closest("button") : null;
    const { date, move, action } = button?.dataset ?? {};
    const day = date === undefined ? null : parseDate(date);
    if (day !== null) return [{ type: "PICK", day }];
    if (move === "month-prev" || move === "month-next") return monthEvents(move, state);
    if (action === "CLEAR" || action === "DONE") return [{ type: action }];
    return [];
}

function monthEvents(
    move: "month-prev" | "month-next",
    state: PickerState,
): readonly PickerEvent[] {
    // The core moves focus only while the grid is the panel in use.
    const toGrid = state.mode === "datetime" && state.view?.panel !== "grid";
    const moveEvent: PickerEvent = { type: "MOVE", move };
    return toGrid ? [{ type: "PANEL", panel: "grid" }, moveEvent] : [moveEvent];
}

/**
 * The date-time panel that `target` belongs to. Focus on a button (Done, the
 * month arrows) changes no panel, so a click doesn't re-render under it.
 */
export function panelOf(
    target: EventTarget | null,
    time: HTMLInputElement | null,
): "grid" | "time" | null {
    if (target !== null && target === time) return "time";
    return target instanceof HTMLElement && target.classList.contains("day") ? "grid" : null;
}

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
