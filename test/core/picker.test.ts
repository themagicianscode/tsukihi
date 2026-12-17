import { describe, expect, it } from "vitest";
import {
    nextPicker,
    rangeBetween,
    rangePicker,
    singlePicker,
    visibleMonth,
    type FocusMove,
    type PickerConfig,
    type PickerEvent,
    type PickerState,
} from "../../src/core/index.ts";
import { d, runPicker } from "./helpers.ts";

const desktop: PickerConfig = {
    constraints: { min: d("2026-12-01"), disabled: new Set([d("2026-12-20")]) },
    today: d("2026-12-15"),
    weekStart: 1,
    closeOnComplete: true,
};
const phone: PickerConfig = { ...desktop, closeOnComplete: false };

const OPEN: PickerEvent = { type: "OPEN" };
const pick = (day: string): PickerEvent => ({ type: "PICK", day: d(day) });
const stay = rangeBetween(d("2026-12-10"), d("2026-12-12"));

function run(from: PickerState, events: readonly PickerEvent[], config = desktop): PickerState {
    return runPicker(from, events, config);
}

function view(state: PickerState) {
    if (state.view === null) throw new Error("expected an open picker");
    return state.view;
}

function rangeView(state: PickerState) {
    if (state.mode !== "range" || state.view === null) throw new Error("expected an open range");
    return state.view;
}

describe("picker: range mode", () => {
    it("closes on the second pick on desktop and swaps an early end", () => {
        const state = run(rangePicker(), [OPEN, pick("2026-12-12"), pick("2026-12-10")]);
        expect(state).toEqual(rangePicker(stay));
    });

    it("waits for DONE on the phone", () => {
        const picked = run(rangePicker(), [OPEN, pick("2026-12-10"), pick("2026-12-12")], phone);
        expect(rangeView(picked).draft).toEqual({ kind: "complete", range: stay });
        expect(run(picked, [{ type: "DONE" }], phone)).toEqual(rangePicker(stay));
    });

    it("refuses a range over a disabled day and keeps the start", () => {
        const state = run(rangePicker(), [OPEN, pick("2026-12-18"), pick("2026-12-22")]);
        expect(rangeView(state).problem).toBe("disabled-inside");
        expect(rangeView(state).draft).toEqual({
            kind: "start",
            start: d("2026-12-18"),
            hover: null,
        });
    });

    it("refuses a pick on a disabled or before-min day, and only moves focus there", () => {
        const start = run(rangePicker(), [OPEN]);
        for (const day of ["2026-12-20", "2026-11-30"]) {
            const after = nextPicker(start, pick(day), desktop);
            expect(rangeView(after)).toEqual({ ...rangeView(start), focus: d(day) });
            expect(after.committed).toBe(start.committed);
            expect(nextPicker(after, pick(day), desktop)).toBe(after);
        }
    });

    it("previews the band only while it waits for an end", () => {
        const hover: PickerEvent = { type: "HOVER", day: d("2026-12-14") };
        const start = run(rangePicker(), [OPEN]);
        expect(nextPicker(start, hover, desktop)).toBe(start);
        const waiting = run(start, [pick("2026-12-10"), hover]);
        expect(rangeView(waiting).draft).toMatchObject({ hover: d("2026-12-14") });
        expect(nextPicker(waiting, hover, desktop)).toBe(waiting);
        const moved = run(waiting, [{ type: "MOVE", move: "day-next" }]);
        expect(rangeView(moved).draft).toMatchObject({ hover: d("2026-12-11") });
    });

    it("restores the committed range on CANCEL, but not after CLEAR", () => {
        const from = rangePicker(stay);
        const picked = run(from, [OPEN, pick("2026-12-02")]);
        expect(run(picked, [{ type: "CANCEL" }])).toEqual(from);
        const cleared = run(picked, [{ type: "CLEAR" }]);
        expect(rangeView(cleared).draft).toEqual({ kind: "empty" });
        expect(run(cleared, [{ type: "CANCEL" }])).toEqual(rangePicker());
    });

    it("closes without a change on DONE before the range is complete", () => {
        const from = rangePicker(stay);
        expect(run(from, [OPEN, pick("2026-12-02"), { type: "DONE" }], phone)).toEqual(from);
    });

    it("ignores events that need an open picker while closed", () => {
        const from = rangePicker(stay);
        const events: readonly PickerEvent[] = [
            { type: "CANCEL" },
            { type: "DONE" },
            { type: "MOVE", move: "day-next" },
        ];
        expect(run(from, events)).toBe(from);
        expect(visibleMonth(from)).toBeNull();
    });
});

describe("picker: single-date mode", () => {
    it("commits and closes on a pick", () => {
        const state = run(singlePicker(), [OPEN, pick("2026-12-24")]);
        expect(state).toEqual(singlePicker(d("2026-12-24")));
    });

    it("empties the value on CLEAR while closed and stays closed", () => {
        const state = run(singlePicker(d("2026-12-24")), [{ type: "CLEAR" }]);
        expect(state).toEqual(singlePicker());
        expect(run(state, [{ type: "CLEAR" }])).toBe(state);
    });

    it("stays open on CLEAR and ignores DONE and HOVER", () => {
        const state = run(singlePicker(d("2026-12-24")), [OPEN, { type: "CLEAR" }]);
        expect(state.committed).toBeNull();
        const ignored: readonly PickerEvent[] = [
            { type: "DONE" },
            { type: "HOVER", day: d("2026-12-03") },
        ];
        expect(run(state, ignored)).toBe(state);
    });
});

describe("picker: focus", () => {
    const focusOnOpen = (from: PickerState, config = desktop) =>
        view(run(from, [OPEN], config)).focus;

    it("starts on the selected day, else today", () => {
        expect(focusOnOpen(rangePicker(stay))).toBe(d("2026-12-10"));
        expect(focusOnOpen(singlePicker(d("2026-12-24")))).toBe(d("2026-12-24"));
        expect(focusOnOpen(singlePicker())).toBe(d("2026-12-15"));
    });

    it("starts on the first free day when today can't be picked", () => {
        const today = d("2026-12-20");
        expect(focusOnOpen(rangePicker(), { ...desktop, today })).toBe(d("2026-12-21"));
        const early = { ...desktop, today: d("2026-11-02") };
        expect(focusOnOpen(rangePicker(), early)).toBe(d("2026-12-01"));
        const birthDate = { ...desktop, constraints: { max: d("2008-12-15") } };
        expect(focusOnOpen(singlePicker(), birthDate)).toBe(d("2008-12-15"));
        const lastDayTaken = {
            ...desktop,
            constraints: { max: d("2008-12-15"), disabled: new Set([d("2008-12-15")]) },
        };
        expect(focusOnOpen(singlePicker(), lastDayTaken)).toBe(d("2008-12-14"));
        const noFreeDay = { ...desktop, today, constraints: { min: today, disabled: () => true } };
        expect(focusOnOpen(rangePicker(), noFreeDay)).toBe(today);
        const later = {
            ...noFreeDay,
            constraints: { ...noFreeDay.constraints, min: d("2027-06-01") },
        };
        expect(focusOnOpen(rangePicker(), later)).toBe(d("2027-06-01"));
    });

    it("searches a year each way inside min and max, and stops at year 9999", () => {
        const today = d("2026-12-15");
        const only = (free: string) => ({
            ...desktop,
            today,
            constraints: { disabled: (day: string) => day !== free },
        });
        // 366 days on is past the year the search covers.
        expect(focusOnOpen(singlePicker(), only("2027-12-16"))).toBe(today);
        expect(focusOnOpen(singlePicker(), only("2027-12-15"))).toBe(d("2027-12-15"));
        const capped = {
            ...desktop,
            today,
            constraints: { max: d("2026-12-17"), disabled: (day: string) => day <= "2026-12-17" },
        };
        expect(focusOnOpen(singlePicker(), capped)).toBe(today);
        const last = d("9999-12-31");
        const lastTaken = { ...desktop, today: last, constraints: { disabled: new Set([last]) } };
        expect(focusOnOpen(singlePicker(), lastTaken)).toBe(d("9999-12-30"));
    });

    it("moves by day, week, month, year and to the week's ends", () => {
        const from = run(singlePicker(), [OPEN]);
        const after = (move: FocusMove) => view(run(from, [{ type: "MOVE", move }])).focus;
        expect(after("day-prev")).toBe(d("2026-12-14"));
        expect(after("day-next")).toBe(d("2026-12-16"));
        expect(after("week-prev")).toBe(d("2026-12-08"));
        expect(after("week-next")).toBe(d("2026-12-22"));
        expect(after("month-prev")).toBe(d("2026-11-15"));
        expect(after("month-next")).toBe(d("2027-01-15"));
        expect(after("year-prev")).toBe(d("2025-12-15"));
        expect(after("year-next")).toBe(d("2027-12-15"));
        expect(after("week-start")).toBe(d("2026-12-14"));
        expect(after("week-end")).toBe(d("2026-12-20"));
    });

    it("clamps the day when it moves into a shorter month", () => {
        const config = { ...desktop, today: d("2027-01-31") };
        const state = run(rangePicker(), [OPEN, { type: "MOVE", move: "month-next" }], config);
        expect(view(state).focus).toBe(d("2027-02-28"));
        expect(visibleMonth(state)).toBe(d("2027-02-01"));
    });

    it("stays put at the last day of year 9999", () => {
        const config = { ...desktop, today: d("9999-12-31") };
        const open = run(singlePicker(), [OPEN], config);
        expect(run(open, [{ type: "MOVE", move: "day-next" }], config)).toBe(open);
        expect(run(open, [{ type: "MOVE", move: "month-next" }], config)).toBe(open);
    });
});

describe("picker: typed values", () => {
    const setDate = (day: string): PickerEvent => ({ type: "SET_DATE", day: d(day) });

    it("commits a typed day while closed, and refuses one the constraints don't allow", () => {
        expect(run(singlePicker(), [setDate("2026-12-24")]).committed).toBe(d("2026-12-24"));
        const refused = run(singlePicker(d("2026-12-24")), [setDate("2026-12-20")]);
        expect(refused.committed).toBe(d("2026-12-24"));
    });

    it("moves focus to a typed day while open, and CANCEL keeps it", () => {
        const open = run(singlePicker(), [OPEN, setDate("2027-01-05")]);
        expect(visibleMonth(open)).toBe(d("2027-01-01"));
        expect(run(open, [{ type: "CANCEL" }]).committed).toBe(d("2027-01-05"));
    });

    it("commits a typed range only when checkRange passes", () => {
        const typed = (range: ReturnType<typeof rangeBetween>): PickerEvent => ({
            type: "SET_RANGE",
            range,
        });
        expect(run(rangePicker(), [typed(stay)]).committed).toEqual(stay);
        const overDisabled = rangeBetween(d("2026-12-19"), d("2026-12-21"));
        expect(run(rangePicker(stay), [typed(overDisabled)]).committed).toEqual(stay);
        const open = run(rangePicker(), [OPEN, typed(stay)]);
        expect(rangeView(open).draft).toEqual({ kind: "complete", range: stay });
    });

    it("ignores a typed value of another mode", () => {
        const single = singlePicker();
        expect(run(single, [{ type: "SET_RANGE", range: stay }])).toBe(single);
    });
});

describe("picker: constraints that change while open", () => {
    it("refuses DONE on a draft that now spans a disabled day", () => {
        const open = run(rangePicker(), [OPEN, pick("2026-12-10"), pick("2026-12-12")], phone);
        const stricter = {
            ...phone,
            constraints: { ...phone.constraints, disabled: new Set([d("2026-12-11")]) },
        };
        const state = runPicker(open, [{ type: "DONE" }], stricter);
        expect(state.committed).toBeNull();
        expect(rangeView(state).problem).toBe("disabled-inside");
    });
});
