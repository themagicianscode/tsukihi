import { describe, expect, it } from "vitest";
import { dayCells, type DayLook } from "../../src/component/day-look.ts";
import {
    dateTimePicker,
    rangePicker,
    singlePicker,
    type PickerConfig,
    type PickerEvent,
    type PickerState,
} from "../../src/core/index.ts";
import { d, runPicker, tz } from "../core/helpers.ts";

const config: PickerConfig = {
    constraints: { min: d("2026-12-02"), disabled: new Set([d("2026-12-20")]) },
    today: d("2026-12-15"),
    weekStart: 1,
    closeOnComplete: true,
};

const OPEN: PickerEvent = { type: "OPEN" };
const pick = (day: string): PickerEvent => ({ type: "PICK", day: d(day) });
const hover = (day: string): PickerEvent => ({ type: "HOVER", day: d(day) });

/** The look of each listed day, after `events`. */
function looks(state: PickerState, events: readonly PickerEvent[], days: readonly string[]) {
    const cells = dayCells(runPicker(state, events, config), config) ?? [];
    return days.map((day) => cells.find((c) => c.date === day)?.look);
}

describe("day cells", () => {
    it("has none while closed", () => {
        expect(dayCells(singlePicker(), config)).toBeNull();
    });

    it("shows 42 days from the Monday before the month, with one focused cell and today", () => {
        const cells = dayCells(runPicker(singlePicker(), [OPEN], config), config) ?? [];
        expect(cells).toHaveLength(42);
        expect(cells[0]?.date).toBe("2026-11-30");
        expect(cells.filter((c) => c.focused).map((c) => c.date)).toEqual(["2026-12-15"]);
        expect(cells.filter((c) => c.today).map((c) => c.date)).toEqual(["2026-12-15"]);
    });

    it("marks days outside the month, refused days and the committed day", () => {
        const days = ["2026-11-30", "2026-12-01", "2026-12-20", "2026-12-24", "2027-01-01"];
        const want: DayLook[] = ["outside", "disabled", "disabled", "selected", "outside"];
        expect(looks(singlePicker(d("2026-12-24")), [OPEN], days)).toEqual(want);
        const cells = dayCells(runPicker(singlePicker(), [OPEN], config), config) ?? [];
        expect(cells.find((c) => c.date === "2026-12-20")?.selectable).toBe(false);
    });

    it("draws a complete range on the phone sheet as start, band and end", () => {
        const days = ["2026-12-23", "2026-12-24", "2026-12-25", "2026-12-28", "2026-12-29"];
        const want: DayLook[] = ["default", "range-start", "in-range", "range-end", "default"];
        const phone = { ...config, closeOnComplete: false };
        const state = runPicker(
            rangePicker(),
            [OPEN, pick("2026-12-24"), pick("2026-12-28")],
            phone,
        );
        const cells = dayCells(state, phone) ?? [];
        expect(days.map((day) => cells.find((c) => c.date === day)?.look)).toEqual(want);
    });

    it("keeps the picked start solid and dashes the hovered end, also before the start", () => {
        const after = looks(
            rangePicker(),
            [OPEN, pick("2026-12-24"), hover("2026-12-27")],
            ["2026-12-24", "2026-12-25", "2026-12-27"],
        );
        expect(after).toEqual(["range-start", "preview", "preview-end"]);
        const before = looks(
            rangePicker(),
            [OPEN, pick("2026-12-24"), hover("2026-12-21")],
            ["2026-12-21", "2026-12-22", "2026-12-24"],
        );
        expect(before).toEqual(["preview-start", "preview", "range-end"]);
    });

    it("shows a lone start, and a start hovered on itself, as selected", () => {
        expect(looks(rangePicker(), [OPEN, pick("2026-12-24")], ["2026-12-24"])).toEqual([
            "selected",
        ]);
        const self = [OPEN, pick("2026-12-24"), hover("2026-12-25"), hover("2026-12-24")];
        expect(looks(rangePicker(), self, ["2026-12-24"])).toEqual(["selected"]);
    });

    it("shows the picked day of a date-time picker before it commits", () => {
        const state = dateTimePicker(tz("Europe/Warsaw"), false);
        expect(looks(state, [OPEN, pick("2026-12-24")], ["2026-12-24"])).toEqual(["selected"]);
    });
});
