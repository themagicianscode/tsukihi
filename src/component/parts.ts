import { parseDate, type ISODate } from "../core/index.ts";
import type { DayCellModel } from "./day-look.ts";
import { el, icon } from "./dom.ts";
import { ZONE_WORDS } from "./messages.ts";

// The reusable parts, one per component in the Paper file (CalendarHeader,
// MonthGrid, DayCell, IconButton, Button, Field, TimeField, ZoneLabel). Each
// builds plain nodes. styles.ts gives them the look from Paper.

/** The icons of Paper's IconButton, as SVG paths on a 24px grid. */
export const ICONS = {
    prev: "M14 6l-6 6 6 6",
    next: "M10 6l6 6-6 6",
    chevron: "M7 10l5 5 5-5",
    calendar:
        "M5.5 5.5h13a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18V7a1.5 1.5 0 0 1 1.5-1.5zM4 10h16M8.5 3.5v4M15.5 3.5v4",
    check: "M5 12.5l4.5 4.5L19 7.5",
    search: "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13zM15.5 15.5L20 20",
    globe: "M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0zM4 12h16M12 4c2.4 2.2 3.5 5 3.5 8s-1.1 5.8-3.5 8c-2.4-2.2-3.5-5-3.5-8s1.1-5.8 3.5-8z",
} as const;

/** IconButton: a 44px square button with an icon and an accessible name. */
export function iconButton(name: keyof typeof ICONS, label: string): HTMLButtonElement {
    return el(
        "button",
        { type: "button", class: "icon-button", "aria-label": label },
        icon(ICONS[name]),
    );
}

/** Button: a text button, `primary` (ink) or `ghost`. */
export function button(label: string, variant: "primary" | "ghost"): HTMLButtonElement {
    return el("button", { type: "button", class: `button ${variant}` }, label);
}

/** The words the header needs, already in the user's language. */
export interface HeaderText {
    readonly month: string;
    readonly year: string;
    /** Whether the locale writes the year first (ja: 2026年12月). */
    readonly yearFirst: boolean;
    readonly prevLabel: string;
    readonly nextLabel: string;
}

/**
 * CalendarHeader: the month and year as the dialog's title, and the month
 * buttons. The title is a button that opens the month and year wheel, which
 * hides the month buttons while it is open.
 */
export function calendarHeader(text: HeaderText, titleId: string, wheelOpen: boolean): HTMLElement {
    const month = el("span", { class: "title-month" }, text.month);
    const year = el("span", { class: "title-year" }, text.year);
    const toggle = el("button", {
        type: "button",
        class: "title-button",
        "data-wheel": "toggle",
        "aria-expanded": String(wheelOpen),
    });
    toggle.append(
        ...(text.yearFirst ? [year, " ", month] : [month, " ", year]),
        icon(ICONS.chevron),
    );
    const title = el("h2", { class: "title", id: titleId, "aria-live": "polite" }, toggle);
    if (wheelOpen) return el("div", { class: "header" }, title);
    const prev = iconButton("prev", text.prevLabel);
    prev.dataset["move"] = "month-prev";
    const next = iconButton("next", text.nextLabel);
    next.dataset["move"] = "month-next";
    return el("div", { class: "header" }, title, el("div", { class: "month-nav" }, prev, next));
}

/** What one day cell shows: the model plus the words for it. */
export interface DayCellText {
    /** The day number in the locale's digits. */
    readonly label: string;
    /** The full date for assistive technology, such as "Thursday, 24 December 2026". */
    readonly name: string;
}

/** DayCell: a grid cell holding the day button. The cell draws the range band. */
export function dayCell(model: DayCellModel, text: DayCellText): HTMLTableCellElement {
    const chosen = model.look === "selected" || model.look.startsWith("range-");
    const day = el(
        "button",
        {
            type: "button",
            class: "day",
            tabindex: model.focused ? "0" : "-1",
            "data-date": model.date,
            "aria-label": text.name,
            "aria-pressed": chosen ? "true" : "false",
            "aria-disabled": model.selectable ? null : "true",
            "aria-current": model.today ? "date" : null,
        },
        text.label,
    );
    return el("td", { class: "cell", "data-look": model.look }, day);
}

/** MonthGrid: the weekday row and six weeks of day cells. */
export function monthGrid(
    weekdays: readonly string[],
    cells: readonly HTMLTableCellElement[],
    titleId: string,
): HTMLTableElement {
    const head = el("tr", {}, ...weekdays.map((w) => el("th", { scope: "col", abbr: w }, w)));
    const rows = Array.from({ length: cells.length / 7 }, (_, week) =>
        el("tr", {}, ...cells.slice(week * 7, week * 7 + 7)),
    );
    return el(
        "table",
        { class: "grid", role: "grid", "aria-labelledby": titleId },
        el("thead", {}, head),
        el("tbody", {}, ...rows),
    );
}

/** The parts of a Field the element reads and updates. */
export interface FieldParts {
    readonly root: HTMLElement;
    /** The bordered box around the input, where a trigger button goes. */
    readonly box: HTMLElement;
    readonly input: HTMLInputElement;
    readonly message: HTMLElement;
}

/** Field: a label, a text input and a message line for hints and errors. */
export function field(label: string, placeholder: string, id: string): FieldParts {
    const input = el("input", {
        type: "text",
        id,
        class: "input",
        placeholder,
        autocomplete: "off",
        inputmode: "numeric",
        "aria-describedby": `${id}-message`,
    });
    const message = el("span", { class: "message", id: `${id}-message`, "aria-live": "polite" });
    const box = el("div", { class: "box" }, input);
    const root = el("div", { class: "field" }, el("label", { for: id }, label), box, message);
    return { root, box, input, message };
}

/** TimeField: the time input in the panel, `HH:MM` in tabular figures. */
export function timeField(label: string, id: string): FieldParts {
    const parts = field(label, "HH:MM", id);
    parts.root.classList.add("time-field");
    return parts;
}

/** The zone's words for the zone label. */
export interface ZoneText {
    /** The exemplar city, such as "Warsaw". */
    readonly city: string;
    /** The offset on the picked day, such as "UTC+01:00". */
    readonly offset: string;
    /** The IANA name, such as "Europe/Warsaw". */
    readonly zone: string;
}

/**
 * ZoneLabel: the city, the offset and the IANA name of the value's zone,
 * with a globe button that opens the zone list when the selector is on.
 */
export function zoneLabel(text: ZoneText, selector: boolean): HTMLElement {
    const cityRow = el(
        "span",
        { class: "zone-city-row" },
        el("span", { class: "zone-city" }, text.city),
        el("span", { class: "zone-offset" }, text.offset),
    );
    const names = el(
        "div",
        { class: "zone" },
        cityRow,
        el("span", { class: "zone-id" }, text.zone),
    );
    if (!selector) return names;
    const globe = iconButton("globe", ZONE_WORDS.open);
    globe.dataset["panel"] = "zones";
    return el("div", { class: "zone-label" }, names, globe);
}

/** Shows `text` under a field as an error, or clears it with `null`. */
export function showMessage(f: FieldParts, text: string | null): void {
    f.message.textContent = text ?? "";
    f.root.toggleAttribute("data-invalid", text !== null);
    f.input.setAttribute("aria-invalid", text === null ? "false" : "true");
}

/** The day of the day button at or around `target`, or `null`. */
export function dayOf(target: EventTarget | null): ISODate | null {
    if (!(target instanceof Element)) return null;
    const date = target.closest<HTMLElement>(".day")?.dataset["date"];
    return date === undefined ? null : parseDate(date);
}

/**
 * A selector that finds the replacement of the focused panel button after a
 * render: the day with tabindex 0, the same month arrow, or the same action.
 */
export function focusKey(active: Element | null): string | null {
    if (!(active instanceof HTMLElement)) return null;
    if (active.classList.contains("day")) return ".day[tabindex='0']";
    const { move, action, panel, wheel } = active.dataset;
    if (move !== undefined) return `[data-move='${move}']`;
    if (wheel !== undefined) return `[data-wheel='${wheel}']`;
    if (panel !== undefined) return `[data-panel='${panel}']`;
    return action === undefined ? null : `[data-action='${action}']`;
}
