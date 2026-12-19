import {
    toParts,
    type ISODate,
    type Locale,
    type PickerConfig,
    type PickerState,
    type RangeProblem,
} from "../core/index.ts";
import { dayCells } from "./day-look.ts";
import { el } from "./dom.ts";
import { dateTimeMessage, rangeMessage } from "./messages.ts";
import { button, calendarHeader, dayCell, monthGrid, zoneLabel } from "./parts.ts";
import {
    dayWords,
    headerText,
    weekdayRow,
    wheelText,
    zoneText,
    type YearBounds,
} from "./picker-text.ts";
import { rangeSummary } from "./summary.ts";
import { monthYearWheel } from "./wheel.ts";
import { zoneHeader, zoneList } from "./zones.ts";

// The open panel's contents for a state, built from the parts. The element
// swaps them in after each event, so the panel always matches the state.

/** What the panel needs besides the state. */
export interface PanelContext {
    readonly config: PickerConfig;
    readonly locale: Locale;
    /** The id of the panel's title, for aria-labelledby. */
    readonly titleId: string;
    /** The text in the zone search field. */
    readonly zoneSearch: string;
    /** The element's resolved direction, which a page's `dir` can set. */
    readonly rtl: boolean;
    /** Whether the month and year wheel replaces the grid. */
    readonly wheel: boolean;
}

/**
 * The parts of the open panel that change with the state. The time field
 * isn't here: the element keeps it in place, so typing in it keeps focus.
 */
export interface PanelParts {
    /** The range summary line, only on the phone sheet. */
    readonly summary: HTMLElement | null;
    readonly header: HTMLElement;
    /** The month grid, or the month and year wheel while it is open. */
    readonly grid: HTMLElement;
    readonly zone: HTMLElement | null;
    /** The zone list, only while the zone selector is open. */
    readonly zones: HTMLElement | null;
    readonly problem: string | null;
    readonly footer: HTMLElement;
}

type ZoneParts = Pick<PanelParts, "zone" | "zones">;

/** The changing parts of the panel for an open state, or `null` while closed. */
export function panelParts(state: PickerState, context: PanelContext): PanelParts | null {
    const { config, locale, titleId } = context;
    const grid = gridPart(state, context);
    if (grid === null || state.view === null) return null;
    const { zone, zones } = zoneParts(state, context.zoneSearch);
    const sheetRange = state.mode === "range" && !config.closeOnComplete;
    return {
        summary: sheetRange ? rangeSummary(state.view.draft, locale, context.rtl) : null,
        header:
            zones === null
                ? calendarHeader(headerText(state.view.focus, locale), titleId, context.wheel)
                : zoneHeader(titleId),
        grid,
        zone,
        zones,
        problem: problemText(state, context),
        footer: footer(state, config),
    };
}

/** The month grid, or the wheel while it is open. `null` while closed. */
function gridPart(
    state: PickerState,
    { config, locale, titleId, wheel }: PanelContext,
): HTMLElement | null {
    const cells = dayCells(state, config);
    if (cells === null || state.view === null) return null;
    if (wheel) return monthYearWheel(wheelText(state.view.focus, locale, yearBounds(config)));
    const words = dayWords(locale);
    return monthGrid(
        weekdayRow(locale, config.weekStart),
        cells.map((cell) => dayCell(cell, words(cell.date))),
        titleId,
    );
}

function yearBounds({ constraints: { min, max } }: PickerConfig): YearBounds {
    const yearOf = (day: ISODate | undefined) =>
        day === undefined ? undefined : toParts(day).year;
    return { min: yearOf(min), max: yearOf(max) };
}

/** The zone label under the time, and the zone list while it is open. */
function zoneParts(state: PickerState, search: string): ZoneParts {
    if (state.mode !== "datetime" || state.view === null) return { zone: null, zones: null };
    const { view } = state;
    const date = view.date ?? view.focus;
    const zone = zoneLabel(zoneText(view.timeZone, date, view.time), state.zoneSelector);
    if (view.panel !== "zones") return { zone, zones: null };
    const query = { current: view.timeZone, text: search, date, time: view.time };
    return { zone, zones: zoneList(query) };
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
    /** Carries `data-zones` while the zone list replaces the grid and the time. */
    readonly body: HTMLElement;
    readonly summary: HTMLElement;
    readonly header: HTMLElement;
    readonly grid: HTMLElement;
    readonly zone: HTMLElement;
    readonly zones: HTMLElement;
    readonly problem: HTMLElement;
    readonly footer: HTMLElement;
}

/**
 * The panel's body and footer, with the time field (if any) in its own row,
 * and the zone search field (if any) above the zone list.
 */
export function panelFrame(
    time: HTMLElement | null,
    search: { readonly root: HTMLElement; readonly list: HTMLElement } | null,
): PanelFrame {
    const slot = () => el("div", { class: "slot" });
    const [summary, header, grid, zone, footer] = [slot(), slot(), slot(), slot(), slot()];
    const zones = search?.list ?? slot();
    grid.classList.add("grid-slot");
    const problem = el("p", { class: "problem", role: "alert" });
    const body = el("div", { class: "body" }, summary, header, grid);
    if (search !== null) body.append(search.root);
    if (time !== null) body.append(el("div", { class: "time-row" }, time, zone));
    body.append(problem);
    return { nodes: [body, footer], body, summary, header, grid, zone, zones, problem, footer };
}

/**
 * Puts `parts` into the frame's places. A part equal to the one shown stays,
 * so a button under the pointer isn't swapped between mousedown and click.
 */
export function fillFrame(frame: PanelFrame, parts: PanelParts): void {
    swap(frame.summary, parts.summary);
    swap(frame.header, parts.header);
    swap(frame.grid, parts.grid);
    swap(frame.zone, parts.zone);
    swap(frame.zones, parts.zones);
    frame.body.toggleAttribute("data-zones", parts.zones !== null);
    frame.problem.textContent = parts.problem ?? "";
    swap(frame.footer, parts.footer);
}

function swap(place: HTMLElement, next: HTMLElement | null): void {
    const shown = place.firstElementChild;
    if (next === null) place.replaceChildren();
    else if (shown === null || !shown.isEqualNode(next)) place.replaceChildren(next);
}
