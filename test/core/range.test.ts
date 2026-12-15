import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
    rangeBetween,
    addDays,
    checkRange,
    isDisabled,
    isSelectable,
    makeRange,
    monthGrid,
    rangeContains,
    rangeLength,
    selectRangeDay,
    type DateRange,
    type RangeSelection,
    weekday,
    daysInMonth,
} from "../../src/core/index.ts";
import { d } from "./helpers.ts";

const r = (start: string, end: string): DateRange => rangeBetween(d(start), d(end));

describe("ranges", () => {
    it("refuses inverted ranges", () => {
        expect(makeRange(d("2026-12-20"), d("2026-12-10"))).toBeNull();
        expect(makeRange(d("2026-12-10"), d("2026-12-10"))).toEqual(r("2026-12-10", "2026-12-10"));
    });

    it("counts both ends", () => {
        expect(rangeLength(r("2026-12-24", "2026-12-27"))).toBe(4);
        expect(rangeLength(r("2026-12-24", "2026-12-24"))).toBe(1);
    });

    it("contains its ends", () => {
        const stay = r("2026-12-24", "2026-12-27");
        expect(rangeContains(stay, d("2026-12-24"))).toBe(true);
        expect(rangeContains(stay, d("2026-12-27"))).toBe(true);
        expect(rangeContains(stay, d("2026-12-28"))).toBe(false);
    });
});

describe("constraints", () => {
    const booked = new Set([d("2026-12-25")]);

    it("checks single days", () => {
        const c = { min: d("2026-12-01"), max: d("2026-12-31"), disabled: booked };
        expect(isSelectable(d("2026-11-30"), c)).toBe(false);
        expect(isSelectable(d("2027-01-01"), c)).toBe(false);
        expect(isSelectable(d("2026-12-25"), c)).toBe(false);
        expect(isSelectable(d("2026-12-24"), c)).toBe(true);
    });

    it("accepts a function rule", () => {
        const noWeekends = {
            disabled: (date: string) => [0, 6].includes(new Date(date).getUTCDay()),
        };
        expect(isSelectable(d("2026-12-19"), noWeekends)).toBe(false); // Saturday
        expect(isSelectable(d("2026-12-18"), noWeekends)).toBe(true);
    });

    it("names the first problem with a range", () => {
        expect(checkRange(r("2026-12-24", "2026-12-27"), { disabled: booked })).toEqual({
            ok: false,
            problem: "disabled-inside",
        });
        expect(
            checkRange(r("2026-12-24", "2026-12-27"), {
                disabled: booked,
                allowDisabledInside: true,
            }),
        ).toEqual({ ok: true });
        expect(checkRange(r("2026-12-25", "2026-12-27"), { disabled: booked })).toEqual({
            ok: false,
            problem: "disabled-start",
        });
        expect(checkRange(r("2026-12-20", "2026-12-25"), { disabled: booked })).toEqual({
            ok: false,
            problem: "disabled-end",
        });
        expect(checkRange(r("2026-11-30", "2026-12-02"), { min: d("2026-12-01") })).toEqual({
            ok: false,
            problem: "before-min",
        });
        expect(checkRange(r("2026-12-30", "2027-01-02"), { max: d("2026-12-31") })).toEqual({
            ok: false,
            problem: "after-max",
        });
    });
});

describe("picking a range by clicks", () => {
    it("starts, then completes, then starts over", () => {
        let s: RangeSelection = { kind: "empty" };
        s = selectRangeDay(s, d("2026-12-27"));
        expect(s).toEqual({ kind: "start", start: "2026-12-27" });
        s = selectRangeDay(s, d("2026-12-24"));
        expect(s).toEqual({ kind: "complete", range: r("2026-12-24", "2026-12-27") });
        s = selectRangeDay(s, d("2026-12-30"));
        expect(s).toEqual({ kind: "start", start: "2026-12-30" });
    });

    it("always produces a valid range from any two clicks", () => {
        const day = fc
            .integer({ min: 0, max: 3000 })
            .map((n) => addDays(d("2020-01-01"), n) ?? d("2020-01-01"));
        fc.assert(
            fc.property(day, day, (a, b) => {
                const s = selectRangeDay(selectRangeDay({ kind: "empty" }, a), b);
                if (s.kind !== "complete") throw new Error("expected complete");
                expect(makeRange(s.range.start, s.range.end)).not.toBeNull();
            }),
        );
    });
});

describe("monthGrid", () => {
    it("lays out December 2026 with Monday first", () => {
        const grid = monthGrid(2026, 12, 1);
        expect(grid).not.toBeNull();
        expect(grid).toHaveLength(42);
        expect(grid?.[0]).toEqual({ date: "2026-11-30", inMonth: false });
        expect(grid?.[1]).toEqual({ date: "2026-12-01", inMonth: true });
        expect(grid?.filter((g) => g.inMonth)).toHaveLength(31);
    });

    it("lays out December 2026 with Sunday first", () => {
        expect(monthGrid(2026, 12, 7)?.[0]).toEqual({ date: "2026-11-29", inMonth: false });
    });

    it("starts every week on the chosen weekday", () => {
        fc.assert(
            fc.property(
                fc.integer({ min: 2, max: 9998 }),
                fc.integer({ min: 1, max: 12 }),
                fc.integer({ min: 1, max: 7 }),
                (y, m, ws) => {
                    const weekStart = ws as 1 | 2 | 3 | 4 | 5 | 6 | 7;
                    const grid = monthGrid(y, m, weekStart);
                    expect(grid).not.toBeNull();
                    const first = grid?.[0];
                    if (first === undefined) throw new Error("empty grid");
                    expect(weekday(first.date)).toBe(weekStart);
                    expect(grid?.filter((g) => g.inMonth)).toHaveLength(daysInMonth(y, m));
                },
            ),
        );
    });

    it("returns null for impossible months", () => {
        expect(monthGrid(2026, 13, 1)).toBeNull();
    });
});

describe("laws", () => {
    const day = fc
        .integer({ min: 0, max: 3000 })
        .map((n) => addDays(d("2020-01-01"), n) ?? d("2020-01-01"));

    it("rangeContains agrees with plain comparison of its ends", () => {
        fc.assert(
            fc.property(day, day, day, (a, b, x) => {
                const range = rangeBetween(a, b);
                expect(rangeContains(range, x)).toBe(range.start <= x && x <= range.end);
                expect(range.start <= range.end).toBe(true);
            }),
        );
    });
});

describe("constraint edges", () => {
    const min = d("2026-12-10");
    const max = d("2026-12-20");

    it("lets the min and max days be picked", () => {
        expect(isSelectable(min, { min, max })).toBe(true);
        expect(isSelectable(max, { min, max })).toBe(true);
    });

    it("accepts a range from exactly min to exactly max", () => {
        expect(checkRange(r("2026-12-10", "2026-12-20"), { min, max })).toEqual({ ok: true });
        expect(checkRange(r("2026-12-10", "2026-12-25"), { min })).toEqual({ ok: true });
        expect(checkRange(r("2026-12-01", "2026-12-20"), { max })).toEqual({ ok: true });
    });

    it("disables nothing without a rule", () => {
        expect(isDisabled(min, {})).toBe(false);
        expect(isDisabled(min, { disabled: (day) => day === min })).toBe(true);
    });

    it("finds no problem inside when no inside day is disabled", () => {
        const disabled = new Set([d("2026-12-30")]);
        expect(checkRange(r("2026-12-10", "2026-12-12"), { disabled })).toEqual({ ok: true });
    });
});
