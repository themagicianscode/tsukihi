import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
    daysInMonth,
    rangePicker,
    singlePicker,
    startOfMonth,
    toParts,
    type ISODate,
    type PickerConfig,
    type PickerEvent,
    type PickerState,
} from "../../src/core/index.ts";
import { dates } from "./arbitraries.ts";
import { d, runPicker } from "./helpers.ts";

// SHOW_MONTH: the month and year wheel moves the grid's focus to a month.

const desktop: PickerConfig = {
    constraints: { min: d("2026-12-01") },
    today: d("2026-12-15"),
    weekStart: 1,
    closeOnComplete: true,
};
const OPEN: PickerEvent = { type: "OPEN" };

const run = (from: PickerState, events: readonly PickerEvent[], config = desktop) =>
    runPicker(from, events, config);

/** The open view after the wheel shows `month`. */
function showView(from: PickerState, month: ISODate, config = desktop) {
    const state = run(from, [{ type: "SHOW_MONTH", month }], config);
    if (state.view === null) throw new Error("expected an open picker");
    return state.view;
}

describe("picker: the month and year wheel", () => {
    it("shows a month from the wheel on the same day, clamped to its length", () => {
        const config = { ...desktop, today: d("2027-01-31") };
        const open = run(singlePicker(), [OPEN], config);
        const show = (month: string) => showView(open, d(month), config).focus;
        expect(show("2028-02-01")).toBe(d("2028-02-29"));
        expect(show("2019-06-01")).toBe(d("2019-06-30"));
        expect(show("2027-01-01")).toBe(d("2027-01-31"));
        expect(run(open, [{ type: "SHOW_MONTH", month: d("2027-01-01") }], config)).toBe(open);
        const closed = singlePicker();
        expect(run(closed, [{ type: "SHOW_MONTH", month: d("2030-05-01") }])).toBe(closed);
    });

    it("lands the wheel's focus in the month it shows, on the nearest day", () => {
        fc.assert(
            fc.property(dates, dates, (today, target) => {
                const open = run(singlePicker(), [OPEN], { ...desktop, today, constraints: {} });
                const month = startOfMonth(target);
                const focus = showView(open, month).focus;
                const shown = toParts(focus);
                const wanted = toParts(month);
                expect(startOfMonth(focus)).toBe(month);
                expect(shown.day).toBe(
                    Math.min(toParts(today).day, daysInMonth(wanted.year, wanted.month)),
                );
            }),
        );
    });

    it("previews a waiting range up to the day the wheel shows", () => {
        const waiting = run(rangePicker(), [OPEN, { type: "PICK", day: d("2026-12-18") }]);
        const shown = showView(waiting, d("2027-03-01"));
        expect("draft" in shown && shown.draft).toEqual({
            kind: "start",
            start: d("2026-12-18"),
            hover: d("2027-03-18"),
        });
    });
});
