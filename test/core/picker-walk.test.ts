import { describe, expect, it } from "vitest";
import {
    checkRange,
    dateTimePicker,
    isSelectable,
    nextPicker,
    rangeBetween,
    rangePicker,
    singlePicker,
    type FocusMove,
    type PickerConfig,
    type PickerEvent,
    type PickerState,
    wallTimeExists,
} from "../../src/core/index.ts";
import { d, t, tz } from "./helpers.ts";

// Walks every state reachable within DEPTH events, breadth first, and checks
// the rules from docs/picker-statechart.md on every state and every step.

const DEPTH = 6;

// Clocks in Warsaw skip 02:00 to 03:00 on 29 March 2026, inside the window.
const constraints = {
    min: d("2026-03-26"),
    max: d("2026-04-01"),
    disabled: new Set([d("2026-03-30")]),
};

/** min - 1 to max + 1, so the walk meets every kind of day. */
const days = [
    "2026-03-25",
    "2026-03-26",
    "2026-03-27",
    "2026-03-28",
    "2026-03-29",
    "2026-03-30",
    "2026-03-31",
    "2026-04-01",
    "2026-04-02",
].map(d);

const moves: readonly FocusMove[] = [
    "day-next",
    "week-prev",
    "month-next",
    "month-prev",
    "week-end",
];

const shared: readonly PickerEvent[] = [
    { type: "OPEN" },
    { type: "CANCEL" },
    { type: "CLEAR" },
    { type: "DONE" },
    ...moves.map((move): PickerEvent => ({ type: "MOVE", move })),
    ...days.flatMap((day): PickerEvent[] => [
        { type: "PICK", day },
        { type: "HOVER", day },
    ]),
    // Typed values: one allowed, one the constraints refuse.
    { type: "SET_DATE", day: d("2026-03-31") },
    { type: "SET_DATE", day: d("2026-03-30") },
    { type: "SET_RANGE", range: rangeBetween(d("2026-03-26"), d("2026-03-27")) },
    { type: "SET_RANGE", range: rangeBetween(d("2026-03-29"), d("2026-03-31")) },
];

const warsaw = tz("Europe/Warsaw");

const dateTimeEvents: readonly PickerEvent[] = [
    ...shared.filter((event) => event.type !== "HOVER"),
    { type: "TIME", time: t("02:30") },
    { type: "TIME", time: t("10:00") },
    { type: "PANEL", panel: "grid" },
    { type: "PANEL", panel: "time" },
    { type: "PANEL", panel: "zones" },
    { type: "ZONE_PICK", timeZone: warsaw },
    { type: "ZONE_PICK", timeZone: tz("America/New_York") },
    { type: "SET_DATETIME", value: { date: d("2026-03-31"), time: t("09:00"), timeZone: warsaw } },
    // 02:30 doesn't exist in Warsaw that day.
    { type: "SET_DATETIME", value: { date: d("2026-03-29"), time: t("02:30"), timeZone: warsaw } },
];

const config = (closeOnComplete: boolean): PickerConfig => ({
    constraints,
    today: d("2026-03-30"),
    weekStart: 1,
    closeOnComplete,
});

// closeOnComplete changes nothing in single mode, so it is walked once.
interface Walk {
    readonly name: string;
    readonly starts: readonly PickerState[];
    readonly config: PickerConfig;
    readonly events: readonly PickerEvent[];
}

const walks: readonly Walk[] = [
    {
        name: "single",
        starts: [singlePicker(), singlePicker(d("2026-03-27"))],
        config: config(true),
        events: shared,
    },
    ...[true, false].map(
        (close): Walk => ({
            name: `range, closeOnComplete ${close}`,
            starts: [rangePicker(), rangePicker(rangeBetween(d("2026-03-26"), d("2026-03-28")))],
            config: config(close),
            events: shared,
        }),
    ),
    {
        name: "date-time",
        starts: [
            dateTimePicker(warsaw, true),
            dateTimePicker(warsaw, false, {
                date: d("2026-03-27"),
                time: t("10:00"),
                timeZone: warsaw,
            }),
        ],
        config: config(true),
        events: dateTimeEvents,
    },
];

function checkDateTime(state: Extract<PickerState, { mode: "datetime" }>): void {
    if (!state.zoneSelector) expect(state.view?.panel).not.toBe("zones");
    const draftDay = state.view?.date;
    if (draftDay != null) expect(isSelectable(draftDay, constraints)).toBe(true);
    if (state.committed === null) return;
    expect(isSelectable(state.committed.date, constraints)).toBe(true);
    expect(wallTimeExists(state.committed)).toBe(true);
}

function checkState(state: PickerState): void {
    if (state.mode === "datetime") return checkDateTime(state);
    if (state.mode === "single") {
        if (state.committed !== null) expect(isSelectable(state.committed, constraints)).toBe(true);
        return;
    }
    if (state.committed !== null) expect(checkRange(state.committed, constraints).ok).toBe(true);
    const draft = state.view?.draft;
    if (draft?.kind === "complete") expect(checkRange(draft.range, constraints).ok).toBe(true);
}

/**
 * The committed value changes only on a typed value (SET_*), which it then
 * holds, on CLEAR (open or closed), and while open on the step that closes.
 */
function checkStep(before: PickerState, event: PickerEvent, after: PickerState): void {
    const typed = typedValue(event);
    if (typed !== undefined) {
        if (after.committed !== before.committed) expect(after.committed).toEqual(typed);
    } else if (event.type === "CLEAR") {
        expect(after.committed).toBeNull();
    } else if (before.view === null) {
        expect(after.committed).toBe(before.committed);
    } else if (event.type === "CANCEL" || after.view !== null) {
        expect(after.committed).toBe(before.committed);
    }
}

function typedValue(event: PickerEvent): unknown {
    if (event.type === "SET_DATE") return event.day;
    if (event.type === "SET_RANGE") return event.range;
    return event.type === "SET_DATETIME" ? event.value : undefined;
}

/** The states one event away from `state` that weren't seen before. */
function stepAll(state: PickerState, { config, events }: Walk, seen: Set<string>): PickerState[] {
    const fresh: PickerState[] = [];
    for (const event of events) {
        const after = nextPicker(state, event, config);
        checkStep(state, event, after);
        const key = JSON.stringify(after);
        if (seen.has(key)) continue;
        seen.add(key);
        checkState(after);
        fresh.push(after);
    }
    return fresh;
}

function walk(spec: Walk): number {
    const { starts } = spec;
    const seen = new Set(starts.map((s) => JSON.stringify(s)));
    let frontier = starts;
    for (let depth = 0; depth < DEPTH; depth += 1) {
        frontier = frontier.flatMap((state) => stepAll(state, spec, seen));
    }
    return seen.size;
}

describe("picker: exhaustive state walk", () => {
    for (const spec of walks) {
        it(`keeps every rule in ${spec.name} mode`, () => {
            expect(walk(spec)).toBeGreaterThan(500);
        });
    }
});
