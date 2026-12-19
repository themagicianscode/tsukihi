import { el } from "./dom.ts";

// MonthYearWheel and WheelColumn from Paper: two snapping columns, months and
// years, that replace the grid while the header's title is open. Each column
// is a spinbutton (APG has no wheel pattern; iOS exposes its wheel the same
// way). Rows are for the pointer and the eye, so they stay out of the
// accessibility tree. styles.ts draws the drum.

/** The height of one row: the selected row is a 44px tap target. */
export const ROW_HEIGHT = 44;

/** One column: the labels top to bottom, and which one is selected. */
interface WheelColumnText {
    /** The field's name, such as "month" (Intl.DisplayNames). */
    readonly name: string;
    readonly labels: readonly string[];
    /** The index of the selected label. */
    readonly selected: number;
    /** The selected value and its bounds: a month (1 to 12) or a year. */
    readonly value: number;
    readonly min: number;
    readonly max: number;
}

/** What the wheel shows, already in the user's language. */
export interface WheelText {
    readonly months: WheelColumnText;
    readonly years: WheelColumnText;
    /** Whether the locale writes the year first (ja: 2026年12月). */
    readonly yearFirst: boolean;
}

export type WheelColumnKind = "month" | "year";

/** WheelColumn: a scroll-snap list of rows, focusable as a spinbutton. */
function wheelColumn(kind: WheelColumnKind, text: WheelColumnText): HTMLElement {
    const rows = text.labels.map((label, i) =>
        el("div", { class: "wheel-row", "data-index": String(i) }, el("span", {}, label)),
    );
    return el(
        "div",
        {
            class: `wheel-column wheel-${kind}`,
            role: "spinbutton",
            tabindex: "0",
            "data-wheel": kind,
            "aria-label": text.name,
            "data-selected": String(text.selected),
            "aria-valuenow": String(text.value),
            "aria-valuemin": String(text.min),
            "aria-valuemax": String(text.max),
            "aria-valuetext": text.labels[text.selected],
        },
        el("div", { class: "wheel-rows", "aria-hidden": "true" }, ...rows),
    );
}

/** MonthYearWheel: the two columns in the locale's order, over the selection band. */
export function monthYearWheel(text: WheelText): HTMLElement {
    const month = wheelColumn("month", text.months);
    const year = wheelColumn("year", text.years);
    return el("div", { class: "wheel" }, ...(text.yearFirst ? [year, month] : [month, year]));
}

/**
 * Scrolls each column so its selected row sits in the band. Scroll positions
 * only take effect once the wheel is in the page, so the element calls this
 * after each render.
 */
export function centreWheel(root: ParentNode): void {
    for (const column of root.querySelectorAll<HTMLElement>(".wheel-column")) {
        const top = Number(column.dataset["selected"]) * ROW_HEIGHT;
        if (column.scrollTop !== top) column.scrollTop = top;
    }
}

/** The row index nearest the band in a scrolled column. */
export function rowAt(column: HTMLElement): number {
    return Math.round(column.scrollTop / ROW_HEIGHT);
}
