import { describe, expect, it } from "vitest";
import { gridKey } from "../../src/component/keys.ts";
import { d } from "../core/helpers.ts";

const focus = d("2026-12-24");
const press = (key: string, shiftKey = false) => ({ key, shiftKey });

describe("grid keys", () => {
    it("moves focus with the APG date picker keys", () => {
        const keys = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"];
        const moves = keys.map((k) => gridKey(press(k), focus, "ltr"));
        expect(moves).toEqual(
            ["week-prev", "week-next", "month-prev", "month-next", "week-start", "week-end"].map(
                (move) => ({ type: "MOVE", move }),
            ),
        );
    });

    it("moves a year with Shift+Page Up and Shift+Page Down, and ignores Shift on arrows", () => {
        expect(gridKey(press("PageUp", true), focus, "ltr")).toEqual({
            type: "MOVE",
            move: "year-prev",
        });
        expect(gridKey(press("PageDown", true), focus, "ltr")).toEqual({
            type: "MOVE",
            move: "year-next",
        });
        expect(gridKey(press("ArrowLeft", true), focus, "ltr")).toEqual({
            type: "MOVE",
            move: "day-prev",
        });
    });

    it("follows the screen for left and right, so right-to-left swaps them", () => {
        expect(gridKey(press("ArrowRight"), focus, "ltr")).toEqual({
            type: "MOVE",
            move: "day-next",
        });
        expect(gridKey(press("ArrowRight"), focus, "rtl")).toEqual({
            type: "MOVE",
            move: "day-prev",
        });
        expect(gridKey(press("ArrowLeft"), focus, "rtl")).toEqual({
            type: "MOVE",
            move: "day-next",
        });
    });

    it("picks the focused day with Enter or Space, and cancels with Escape", () => {
        expect(gridKey(press("Enter"), focus, "ltr")).toEqual({ type: "PICK", day: focus });
        expect(gridKey(press(" "), focus, "ltr")).toEqual({ type: "PICK", day: focus });
        expect(gridKey(press("Escape"), focus, "ltr")).toEqual({ type: "CANCEL" });
        expect(gridKey(press("a"), focus, "ltr")).toBeNull();
        expect(gridKey(press("toString"), focus, "ltr")).toBeNull();
    });
});
