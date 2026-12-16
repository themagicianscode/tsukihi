import type { Locale, PickerConfig, PickerState, RangeProblem } from "../core/index.ts";
import { dayCells } from "./day-look.ts";
import { el } from "./dom.ts";
import { dateTimeMessage, rangeMessage } from "./messages.ts";
import { button, calendarHeader, dayCell, monthGrid, zoneLabel } from "./parts.ts";
import { dayWords, headerText, weekdayRow, zoneText } from "./picker-text.ts";

// The open panel's contents for a state, built from the parts. The element
// swaps them in after each event, so the panel always matches the state.

/** What the panel needs besides the state. */
export interface PanelContext {
    readonly config: PickerConfig;
    readonly locale: Locale;
    /** The id of the panel's title, for aria-labelledby. */
    readonly titleId: string;
}

/**
 * The parts of the open panel that change with the state. The time field
 * isn't here: the element keeps it in place, so typing in it keeps focus.
 */
export interface PanelParts {
    readonly header: HTMLElement;
    readonly grid: HTMLTableElement;
    readonly zone: HTMLElement | null;
    readonly problem: string | null;
    readonly footer: HTMLElement;
}

/** The changing parts of the panel for an open state, or `null` while closed. */
export function panelParts(state: PickerState, context: PanelContext): PanelParts | null {
    const { config, locale, titleId } = context;
    const cells = dayCells(state, config);
    if (cells === null || state.view === null) return null;
    const words = dayWords(locale);
    const grid = monthGrid(
        weekdayRow(locale, config.weekStart),
        cells.map((cell) => dayCell(cell, words(cell.date))),
        titleId,
    );
    return {
        header: calendarHeader(headerText(state.view.focus, locale), titleId),
        grid,
        zone: zoneOf(state),
        problem: problemText(state, context),
        footer: footer(state, config),
    };
}

function zoneOf(state: PickerState): HTMLElement | null {
    if (state.mode !== "datetime" || state.view === null) return null;
    const { view } = state;
    return zoneLabel(zoneText(view.timeZone, view.date ?? view.focus, view.time));
}

function problemText(state: PickerState, { config, locale }: PanelContext): string | null {
    if (state.view === null || state.mode === "single") return null;
    if (state.mode === "datetime")
        return state.view.problem === null ? null : dateTimeMessage(state.view.problem);
    const problem: RangeProblem | null = state.view.problem;
    return problem === null ? null : rangeMessage(problem, config.constraints, locale);
}

/**
 * Clear, and Done where a pick doesn't close the picker: the phone sheet
 * and date-time mode. On desktop, single and range pickers show no footer:
 * the field clears when its text is deleted.
 */
function footer(state: PickerState, config: PickerConfig): HTMLElement {
    const row = el("div", { class: "footer" });
    const sheet = !config.closeOnComplete;
    if (state.mode === "datetime" || sheet) row.append(action("Clear", "CLEAR", "ghost"));
    if (state.mode === "datetime" || (sheet && state.mode === "range"))
        row.append(action("Done", "DONE", "primary"));
    return row;
}

function action(label: string, event: "CLEAR" | "DONE", variant: "ghost" | "primary") {
    const node = button(label, variant);
    node.dataset["action"] = event;
    return node;
}

/** Fixed places in the panel. Only their contents change, so the time field keeps focus. */
export interface PanelFrame {
    readonly nodes: readonly HTMLElement[];
    readonly header: HTMLElement;
    readonly grid: HTMLElement;
    readonly zone: HTMLElement;
    readonly problem: HTMLElement;
    readonly footer: HTMLElement;
}

/** The panel's body and footer, with the time field (if any) in its own row. */
export function panelFrame(time: HTMLElement | null): PanelFrame {
    const slot = () => el("div", { class: "slot" });
    const [header, grid, zone, footer] = [slot(), slot(), slot(), slot()];
    const problem = el("p", { class: "problem", role: "alert" });
    const body = el("div", { class: "body" }, header, grid);
    if (time !== null) body.append(el("div", { class: "time-row" }, time, zone));
    body.append(problem);
    return { nodes: [body, footer], header, grid, zone, problem, footer };
}

/**
 * Puts `parts` into the frame's places. A part equal to the one shown stays,
 * so a button under the pointer isn't swapped between mousedown and click.
 */
export function fillFrame(frame: PanelFrame, parts: PanelParts): void {
    swap(frame.header, parts.header);
    swap(frame.grid, parts.grid);
    swap(frame.zone, parts.zone);
    frame.problem.textContent = parts.problem ?? "";
    swap(frame.footer, parts.footer);
}

function swap(place: HTMLElement, next: HTMLElement | null): void {
    const shown = place.firstElementChild;
    if (next === null) place.replaceChildren();
    else if (shown === null || !shown.isEqualNode(next)) place.replaceChildren(next);
}
