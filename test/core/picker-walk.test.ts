import { describe, expect, it } from "vitest";
import {
    checkRange,
    isSelectable,
    nextPicker,
    rangeBetween,
    rangePicker,
    singlePicker,
    type FocusMove,
    type PickerConfig,
    type PickerEvent,
    type PickerState,
} from "../../src/core/index.ts";
import { d } from "./helpers.ts";

// Walks every state reachable within DEPTH events, breadth first, and checks
// the rules from docs/picker-statechart.md on every state and every step.

const DEPTH = 6;

const constraints = {
    min: d("2026-12-02"),
    max: d("2026-12-08"),
    disabled: new Set([d("2026-12-05")]),
};

/** min - 1 to max + 1, so the walk meets every kind of day. */
const days = [
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
    "2026-12-07",
    "2026-12-08",
    "2026-12-09",
].map(d);

const moves: readonly FocusMove[] = [
    "day-next",
    "week-prev",
    "month-next",
    "month-prev",
    "week-end",
];

const events: readonly PickerEvent[] = [
    { type: "OPEN" },
    { type: "CANCEL" },
    { type: "CLEAR" },
    { type: "DONE" },
    ...moves.map((move): PickerEvent => ({ type: "MOVE", move })),
    ...days.flatMap((day): PickerEvent[] => [
        { type: "PICK", day },
        { type: "HOVER", day },
    ]),
];

const config = (closeOnComplete: boolean): PickerConfig => ({
    constraints,
    today: d("2026-12-05"),
    weekStart: 1,
    closeOnComplete,
});

// closeOnComplete changes nothing in single mode, so it is walked once.
const walks: readonly [string, readonly PickerState[], PickerConfig][] = [
    ["single", [singlePicker(), singlePicker(d("2026-12-03"))], config(true)],
    ...[true, false].map((close): [string, PickerState[], PickerConfig] => [
        `range, closeOnComplete ${close}`,
        [rangePicker(), rangePicker(rangeBetween(d("2026-12-02"), d("2026-12-04")))],
        config(close),
    ]),
];

function checkState(state: PickerState): void {
    if (state.mode === "single") {
        if (state.committed !== null) expect(isSelectable(state.committed, constraints)).toBe(true);
        return;
    }
    if (state.committed !== null) expect(checkRange(state.committed, constraints).ok).toBe(true);
    const draft = state.view?.draft;
    if (draft?.kind === "complete") expect(checkRange(draft.range, constraints).ok).toBe(true);
}

/** While open, the committed value changes only on CLEAR or on the step that closes. */
function checkStep(before: PickerState, event: PickerEvent, after: PickerState): void {
    if (before.view === null) {
        expect(after.committed).toBe(before.committed);
    } else if (event.type === "CLEAR") {
        expect(after.committed).toBeNull();
    } else if (event.type === "CANCEL" || after.view !== null) {
        expect(after.committed).toBe(before.committed);
    }
}

/** The states one event away from `state` that weren't seen before. */
function stepAll(state: PickerState, config: PickerConfig, seen: Set<string>): PickerState[] {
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

function walk(starts: readonly PickerState[], config: PickerConfig): number {
    const seen = new Set(starts.map((s) => JSON.stringify(s)));
    let frontier = starts;
    for (let depth = 0; depth < DEPTH; depth += 1) {
        frontier = frontier.flatMap((state) => stepAll(state, config, seen));
    }
    return seen.size;
}

describe("picker: exhaustive state walk", () => {
    for (const [name, starts, config] of walks) {
        it(`keeps every rule in ${name} mode`, () => {
            expect(walk(starts, config)).toBeGreaterThan(500);
        });
    }
});
