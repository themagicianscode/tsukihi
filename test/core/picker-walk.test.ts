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
    { type: "SHOW_MONTH", month: d("2026-05-01") },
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

// The checks return the broken rule, or null, so the hot loop stays free of
// `expect`: about 250,000 steps per range walk made it the largest cost.

function dateTimeProblem(state: Extract<PickerState, { mode: "datetime" }>): string | null {
    if (!state.zoneSelector && state.view?.panel === "zones") return "zones panel without selector";
    const draftDay = state.view?.date;
    if (draftDay != null && !isSelectable(draftDay, constraints)) return "draft day not selectable";
    if (state.committed === null) return null;
    if (!isSelectable(state.committed.date, constraints)) return "committed day not selectable";
    return wallTimeExists(state.committed) ? null : "committed wall time doesn't exist";
}

function stateProblem(state: PickerState): string | null {
    if (state.mode === "datetime") return dateTimeProblem(state);
    if (state.mode === "single") {
        const bad = state.committed !== null && !isSelectable(state.committed, constraints);
        return bad ? "committed day not selectable" : null;
    }
    if (state.committed !== null && !checkRange(state.committed, constraints).ok) {
        return "committed range breaks the constraints";
    }
    const draft = state.view?.draft;
    const badDraft = draft?.kind === "complete" && !checkRange(draft.range, constraints).ok;
    return badDraft ? "complete draft breaks the constraints" : null;
}

/**
 * The committed value changes only on a typed value (SET_*), which it then
 * holds, on CLEAR (open or closed), and while open on the step that closes.
 */
function stepProblem(before: PickerState, event: PickerEvent, after: PickerState): string | null {
    const typed = typedValue(event);
    const kept = after.committed === before.committed;
    if (typed !== undefined) {
        return kept || sameData(after.committed, typed) ? null : "typed value not committed";
    }
    if (event.type === "CLEAR") return after.committed === null ? null : "CLEAR kept a value";
    const mustKeep = before.view === null || event.type === "CANCEL" || after.view !== null;
    return mustKeep && !kept ? "committed value changed without closing" : null;
}

/** Plain data only. A different key order reads as different, which fails safe. */
function sameData(a: unknown, b: unknown): boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}

function typedValue(event: PickerEvent): unknown {
    if (event.type === "SET_DATE") return event.day;
    if (event.type === "SET_RANGE") return event.range;
    return event.type === "SET_DATETIME" ? event.value : undefined;
}

/** The states one event away from `state` that weren't seen before. */
function stepAll(state: PickerState, spec: Walk, seen: Set<string>, problems: string[]) {
    const fresh: PickerState[] = [];
    for (const event of spec.events) {
        const after = nextPicker(state, event, spec.config);
        const step = stepProblem(state, event, after);
        if (step !== null) problems.push(report(step, state, event, after));
        const key = JSON.stringify(after);
        if (seen.has(key)) continue;
        seen.add(key);
        const rule = stateProblem(after);
        if (rule !== null) problems.push(report(rule, state, event, after));
        fresh.push(after);
    }
    return fresh;
}

function report(rule: string, before: PickerState, event: PickerEvent, after: PickerState) {
    return `${rule}: ${JSON.stringify({ before, event, after })}`;
}

/** Every broken rule found, and how many states the walk reached. */
function walk(spec: Walk): { problems: string[]; states: number } {
    const problems: string[] = [];
    const seen = new Set(spec.starts.map((s) => JSON.stringify(s)));
    let frontier = spec.starts;
    for (let depth = 0; depth < DEPTH; depth += 1) {
        frontier = frontier.flatMap((state) => stepAll(state, spec, seen, problems));
    }
    return { problems, states: seen.size };
}

// The range walks reach over 20,000 states and take about 1.2 s on a quiet
// machine, mostly Temporal date math in the core. A busy runner can slow
// them past the default 5 s, as the browsers once did beside them.
const WALK_TIMEOUT_MS = 15_000;

describe("picker: exhaustive state walk", () => {
    for (const spec of walks) {
        it(`keeps every rule in ${spec.name} mode`, { timeout: WALK_TIMEOUT_MS }, () => {
            const { problems, states } = walk(spec);
            expect(problems.slice(0, 3)).toEqual([]);
            expect(states).toBeGreaterThan(500);
        });
    }
});
