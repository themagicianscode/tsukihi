import { fromParts, toParts, type PickerEvent, type PickerState } from "../core/index.ts";
import { onGrid } from "./panel-events.ts";
import { centreWheel, rowAt, rowTop, type WheelColumnKind } from "./wheel.ts";

// The month and year wheel's behaviour. Whether it is open is the panel's
// own view state, like the zone search text: it never changes the value.
// Scrolling, a tap on a row and the arrow keys all send SHOW_MONTH. So the
// grid behind the wheel always shows what the wheel shows
// (docs/picker-statechart.md).

/** What the wheel needs from the element. */
export interface WheelHost {
    readonly dispatch: (event: PickerEvent) => void;
    readonly render: () => void;
}

/** How long a column stays still before its row counts as picked. */
const SETTLE_MS = 120;

/** Up and down step a column: the month column by a month, the year column by a year. */
const STEPS: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1 };

export class WheelControl {
    #open = false;
    #timer: ReturnType<typeof setTimeout> | undefined;
    readonly #panel: HTMLElement;
    readonly #state: () => PickerState;
    readonly #host: WheelHost;

    constructor(panel: HTMLElement, state: () => PickerState, host: WheelHost) {
        this.#panel = panel;
        this.#state = state;
        this.#host = host;
        // Capture: scroll events don't bubble, and a click or key the wheel
        // uses stops here, before the element's own panel listeners.
        panel.addEventListener("scroll", (e) => this.#onScroll(e.target), true);
        panel.addEventListener("click", (e) => this.#click(e), true);
        panel.addEventListener("keydown", (e) => this.#key(e), true);
        // The wheel starts closed each time the panel opens.
        panel.addEventListener("beforetoggle", () => {
            this.#open = false;
        });
    }

    get open(): boolean {
        return this.#open;
    }

    /** Puts each column's selected row in the band. Call after each render. */
    centre(): void {
        if (this.#open) centreWheel(this.#panel);
    }

    /** A click on the title opens or closes the wheel. A tap on a row spins it there. */
    #click(e: MouseEvent): void {
        const target = e.target instanceof Element ? e.target : null;
        const row = target?.closest<HTMLElement>(".wheel-row");
        const column = row?.closest<HTMLElement>(".wheel-column");
        if (target?.closest("[data-wheel='toggle']")) this.#toggle(!this.#open);
        else if (row && column) {
            column.focus();
            column.scrollTo({
                top: rowTop(column, Number(row.dataset["index"])),
                behavior: "smooth",
            });
        } else return;
        e.stopPropagation();
    }

    /**
     * Up and down step a column. Enter and Space on a column close the wheel.
     * Escape anywhere in the panel closes the wheel, not the picker.
     */
    #key(e: KeyboardEvent): void {
        const kind = columnKind(e.target);
        const step = STEPS[e.key];
        const closes =
            e.key === "Escape" || (kind !== null && (e.key === "Enter" || e.key === " "));
        if (kind !== null && step !== undefined) this.#step(kind, step);
        else if (closes && this.#shown() !== null) this.#toggle(false);
        else return;
        e.preventDefault();
        e.stopPropagation();
    }

    /** The open wheel, unless the zone list hides it. */
    #shown(): HTMLElement | null {
        const wheel = this.#panel.querySelector<HTMLElement>(".wheel");
        return this.#open && wheel?.checkVisibility() ? wheel : null;
    }

    /** Steps one column by a month or a year. */
    #step(kind: WheelColumnKind, step: number): void {
        const view = this.#state().view;
        if (view === null) return;
        const { year, month } = toParts(view.focus);
        const index = year * 12 + month - 1 + (kind === "month" ? step : 12 * step);
        this.#show(Math.floor(index / 12), (index % 12) + 1);
    }

    /** Shows a month, if its year is one the year column offers. */
    #show(year: number, month: number): void {
        const years = this.#panel.querySelector(".wheel-year");
        const bound = (name: string) => Number(years?.getAttribute(name));
        if (year < bound("aria-valuemin") || year > bound("aria-valuemax")) return;
        const first = fromParts({ year, month, day: 1 });
        if (first !== null) this.#send({ type: "SHOW_MONTH", month: first });
    }

    /** Sends `event` for the grid's focus, switching a date-time picker to the grid first. */
    #send(event: PickerEvent): void {
        for (const e of onGrid(this.#state(), event)) this.#host.dispatch(e);
    }

    #toggle(open: boolean): void {
        this.#open = open;
        this.#host.render();
        const focus = open ? ".wheel-month" : "[data-wheel='toggle']";
        this.#panel.querySelector<HTMLElement>(focus)?.focus();
    }

    #onScroll(target: EventTarget | null): void {
        if (columnKind(target) === null) return;
        clearTimeout(this.#timer);
        this.#timer = setTimeout(() => this.#settle(), SETTLE_MS);
    }

    /**
     * Shows the month and year that came to rest in the band. It reads both
     * columns, so a flick on one and then the other within SETTLE_MS keeps both.
     */
    #settle(): void {
        const wheel = this.#shown();
        const months = wheel?.querySelector<HTMLElement>(".wheel-month");
        const years = wheel?.querySelector<HTMLElement>(".wheel-year");
        if (!months || !years) return;
        const year = Number(years.getAttribute("aria-valuemin")) + rowAt(years);
        this.#show(year, (rowAt(months) % 12) + 1);
    }
}

function columnKind(target: EventTarget | null): WheelColumnKind | null {
    if (!(target instanceof HTMLElement)) return null;
    const kind = target.dataset["wheel"];
    return kind === "month" || kind === "year" ? kind : null;
}
