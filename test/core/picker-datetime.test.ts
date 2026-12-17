import { describe, expect, it } from "vitest";
import {
    dateTimePicker,
    type PickerConfig,
    type PickerEvent,
    type PickerState,
} from "../../src/core/index.ts";
import { d, runPicker, t, tz } from "./helpers.ts";

const config: PickerConfig = {
    constraints: { min: d("2026-03-01") },
    today: d("2026-03-27"),
    weekStart: 1,
    closeOnComplete: true,
};

const warsaw = tz("Europe/Warsaw");
const tokyo = tz("Asia/Tokyo");
const OPEN: PickerEvent = { type: "OPEN" };
const DONE: PickerEvent = { type: "DONE" };
const pick = (day: string): PickerEvent => ({ type: "PICK", day: d(day) });
const time = (value: string): PickerEvent => ({ type: "TIME", time: t(value) });

function run(from: PickerState, events: readonly PickerEvent[]): PickerState {
    return runPicker(from, events, config);
}

function view(state: PickerState) {
    if (state.mode !== "datetime" || state.view === null) throw new Error("expected open");
    return state.view;
}

describe("picker: date-time mode", () => {
    it("keeps the picker open on a pick and commits date, time and zone on DONE", () => {
        const picked = run(dateTimePicker(warsaw, false), [OPEN, pick("2026-03-28")]);
        expect(view(picked).date).toBe(d("2026-03-28"));
        const state = run(picked, [time("18:30"), DONE]);
        expect(state.committed).toEqual({
            date: d("2026-03-28"),
            time: t("18:30"),
            timeZone: warsaw,
        });
        expect(state.view).toBeNull();
    });

    it("keeps the same state when the time doesn't change, or when closed", () => {
        const picked = run(dateTimePicker(warsaw, false), [OPEN, time("18:30")]);
        expect(run(picked, [time("18:30")])).toBe(picked);
        const closed = dateTimePicker(warsaw, false);
        expect(run(closed, [time("18:30")])).toBe(closed);
    });

    it("names what is missing when DONE comes too early", () => {
        const opened = run(dateTimePicker(warsaw, false), [OPEN, DONE]);
        expect(view(opened).problem).toBe("no-day");
        expect(view(run(opened, [pick("2026-03-28"), DONE])).problem).toBe("no-time");
    });

    it("refuses a time that the clocks skip, and a zone change fixes it", () => {
        const skipped = run(dateTimePicker(warsaw, true), [
            OPEN,
            pick("2026-03-29"),
            time("02:30"),
            DONE,
        ]);
        expect(view(skipped).problem).toBe("skipped-time");
        const moved = run(skipped, [
            { type: "PANEL", panel: "zones" },
            { type: "ZONE_PICK", timeZone: tokyo },
        ]);
        expect(view(moved)).toMatchObject({ timeZone: tokyo, panel: "time", problem: null });
        expect(run(moved, [DONE]).committed).toEqual({
            date: d("2026-03-29"),
            time: t("02:30"),
            timeZone: tokyo,
        });
    });

    it("opens the zone list only when the selector is on", () => {
        const events = [
            OPEN,
            { type: "PANEL", panel: "time" },
            { type: "PANEL", panel: "zones" },
        ] as const;
        expect(view(run(dateTimePicker(warsaw, false), events)).panel).toBe("time");
        const listed = run(dateTimePicker(warsaw, true), events);
        expect(view(listed).panel).toBe("zones");
        expect(view(run(listed, [{ type: "PANEL", panel: "time" }])).panel).toBe("time");
    });

    it("opens on the committed value, and CANCEL drops edits", () => {
        const from = dateTimePicker(warsaw, false, {
            date: d("2026-03-20"),
            time: t("09:00"),
            timeZone: tokyo,
        });
        const opened = view(run(from, [OPEN]));
        expect(opened).toMatchObject({ focus: d("2026-03-20"), time: t("09:00"), timeZone: tokyo });
        expect(run(from, [OPEN, pick("2026-03-28"), { type: "CANCEL" }])).toEqual(from);
    });

    it("empties the value on CLEAR and stays open on the grid", () => {
        const from = dateTimePicker(warsaw, false, {
            date: d("2026-03-20"),
            time: t("09:00"),
            timeZone: warsaw,
        });
        const state = run(from, [OPEN, { type: "PANEL", panel: "time" }, { type: "CLEAR" }]);
        expect(state.committed).toBeNull();
        expect(view(state)).toMatchObject({ date: null, time: null, panel: "grid" });
    });

    it("refuses a pick before min, and ignores events that change nothing", () => {
        const opened = run(dateTimePicker(warsaw, false), [OPEN]);
        const refused = run(opened, [pick("2026-02-28")]);
        expect(view(refused)).toEqual({ ...view(opened), focus: d("2026-02-28") });
        expect(run(refused, [pick("2026-02-28")])).toBe(refused);
        expect(run(opened, [{ type: "PANEL", panel: "grid" }])).toBe(opened);
        expect(run(opened, [{ type: "PANEL", panel: "zones" }])).toBe(opened);
        expect(run(opened, [{ type: "ZONE_PICK", timeZone: tokyo }])).toBe(opened);
        expect(run(opened, [{ type: "HOVER", day: d("2026-03-28") }])).toBe(opened);
    });

    it("drops a committed day that is no longer allowed", () => {
        const from = dateTimePicker(warsaw, false, {
            date: d("2026-02-20"),
            time: t("09:00"),
            timeZone: warsaw,
        });
        const state = run(from, [OPEN, time("10:00"), DONE]);
        expect(view(state)).toMatchObject({ date: null, problem: "no-day" });
    });

    it("moves the grid focus only while the grid has focus, and a pick returns to it", () => {
        const inTime = run(dateTimePicker(warsaw, false), [OPEN, { type: "PANEL", panel: "time" }]);
        expect(run(inTime, [{ type: "MOVE", move: "day-next" }])).toBe(inTime);
        expect(view(run(inTime, [pick("2026-03-28")])).panel).toBe("grid");
    });
});

describe("picker: typed date and time", () => {
    const set = (date: string, value: string): PickerEvent => ({
        type: "SET_DATETIME",
        value: { date: d(date), time: t(value), timeZone: warsaw },
    });

    it("commits a typed date and time, open or closed", () => {
        const closed = run(dateTimePicker(warsaw, false), [set("2026-03-28", "18:30")]);
        expect(closed.committed).toEqual({
            date: d("2026-03-28"),
            time: t("18:30"),
            timeZone: warsaw,
        });
        const open = run(dateTimePicker(warsaw, false), [OPEN, set("2026-03-28", "18:30")]);
        expect(view(open)).toMatchObject({
            focus: d("2026-03-28"),
            date: d("2026-03-28"),
            time: t("18:30"),
        });
    });

    it("refuses a skipped wall time and a day before min", () => {
        const start = dateTimePicker(warsaw, false);
        expect(run(start, [set("2026-03-29", "02:30")])).toBe(start);
        expect(run(start, [set("2026-02-28", "10:00")])).toBe(start);
    });
});

describe("picker: date-time constraints that change while open", () => {
    it("refuses DONE on a picked day that is now disabled", () => {
        const open = run(dateTimePicker(warsaw, false), [OPEN, pick("2026-03-28"), time("18:30")]);
        const stricter = { ...config, constraints: { disabled: new Set([d("2026-03-28")]) } };
        const state = runPicker(open, [DONE], stricter);
        expect(state.committed).toBeNull();
        expect(view(state).problem).toBe("no-day");
    });
});
