import type { FocusMove, ISODate, PickerEvent, TextDirection } from "../core/index.ts";

// Keyboard events on the month grid, as picker events. The keys follow the
// APG date picker dialog pattern, listed in docs/picker-statechart.md.

/** The parts of a KeyboardEvent the grid reads. */
export interface KeyPress {
    readonly key: string;
    readonly shiftKey: boolean;
}

/** Each key's move, and its move with Shift where that differs. */
const MOVES: ReadonlyMap<string, readonly [FocusMove, FocusMove?]> = new Map([
    ["ArrowLeft", ["day-prev"]],
    ["ArrowRight", ["day-next"]],
    ["ArrowUp", ["week-prev"]],
    ["ArrowDown", ["week-next"]],
    ["PageUp", ["month-prev", "year-prev"]],
    ["PageDown", ["month-next", "year-next"]],
    ["Home", ["week-start"]],
    ["End", ["week-end"]],
]);

/** Left and right follow the screen, so they swap meaning in right-to-left text. */
const MIRRORED: ReadonlyMap<string, string> = new Map([
    ["ArrowLeft", "ArrowRight"],
    ["ArrowRight", "ArrowLeft"],
]);

/** The event for a key on the grid, or `null` when the grid doesn't use the key. */
export function gridKey(press: KeyPress, focus: ISODate, dir: TextDirection): PickerEvent | null {
    const move = moveOf(press, dir);
    if (move !== null) return { type: "MOVE", move };
    if (press.key === "Enter" || press.key === " ") return { type: "PICK", day: focus };
    if (press.key === "Escape") return { type: "CANCEL" };
    return null;
}

function moveOf({ key, shiftKey }: KeyPress, dir: TextDirection): FocusMove | null {
    const screenKey = dir === "rtl" ? (MIRRORED.get(key) ?? key) : key;
    const [plain, shifted] = MOVES.get(screenKey) ?? [];
    return (shiftKey ? shifted : undefined) ?? plain ?? null;
}
