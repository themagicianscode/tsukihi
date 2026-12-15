import { describe, expect, it } from "vitest";
import { monthGrid } from "../../src/core/index.ts";

describe("monthGrid at the ends of the calendar", () => {
    it("gives no grid when its first row would start before 0001-01-01", () => {
        // 0001-01-01 is a Monday, so a Sunday-first grid needs 0000-12-31.
        expect(monthGrid(1, 1, 7)).toBeNull();
        expect(monthGrid(1, 1, 1)?.[0]?.date).toBe("0001-01-01");
    });

    it("gives no grid when its last row would end after 9999-12-31", () => {
        expect(monthGrid(9999, 12, 1)).toBeNull();
    });
});
